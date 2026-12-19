import { ref, watch } from "vue";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { toast } from "vue-sonner";
import { HttpError } from "../api/httpError";
import { useExamListQuery, getExamList } from "../api/getExamList";
import { getExamDownloadLink } from "../api/getExamDownloadLink";
import { useUpdateStatusPoller } from "../composables/useUpdateStatusPoller";
import { useErrorToast } from "@/composables/useErrorToast";
import type { ExamItem } from "../types/exam";

function mergeExamLists(base: ExamItem[], extra: ExamItem[]) {
  const seen = new Set<string>();
  const merged: ExamItem[] = [];
  for (const item of [...base, ...extra]) {
    const key = `${item.examDetailsUrl}::${item.row}::${item.pagination}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }
  return merged;
}

export function useExamListData() {
  const errorToast = useErrorToast();
  const exams = ref<ExamItem[]>([]);
  const examsFrequency = ref<ExamItem[]>([]);
  const examsTotal = ref<ExamItem[]>([]);
  const isSyncAvailable = ref<boolean>(true);
  const fetchingFlag = ref({ isAuto: false, isFetching: false });
  const downloadingRows = ref<Set<number>>(new Set());
  const hasNotifiedUpdate = ref(false);
  const isLoadAllEnabled = ref(false);
  const shouldReloadAllAfterUpdate = ref(false);

  const queryClient = useQueryClient();
  const poller = useUpdateStatusPoller();

  const query = useExamListQuery({
    queryConfig: {
      refetchOnWindowFocus: false,
      retry: (failureCount: number, err: unknown) => {
        if (err instanceof Error && "status" in err && (err as any).status === 429) {
          return false;
        }
        return failureCount < 3;
      },
    },
  });

  watch(
    () => query.data.value,
    (data) => {
      if (data?.success && data.data) {
        examsFrequency.value = data.data;
        exams.value = isLoadAllEnabled.value
          ? mergeExamLists(data.data, examsTotal.value)
          : data.data;

        if (data.meta && "isSyncAvailable" in data.meta) {
          isSyncAvailable.value = data.meta.isSyncAvailable;
        }

        const isFresh = data.meta?.isFresh !== false;

        if (hasNotifiedUpdate.value && isFresh) {
          hasNotifiedUpdate.value = false;
          examsTotal.value = [];
          exams.value = examsFrequency.value;
          if (shouldReloadAllAfterUpdate.value) {
            shouldReloadAllAfterUpdate.value = false;
            void fetchMore(true, { force: true });
          }
          toast.success("Đã cập nhật dữ liệu mới");
          return;
        }

        if (hasNotifiedUpdate.value && !isFresh) {
          // Ready signal came, but refetched data is still stale; reset and retry polling.
          hasNotifiedUpdate.value = false;
          shouldReloadAllAfterUpdate.value = false;
        }

        if (!isFresh && isSyncAvailable.value && !hasNotifiedUpdate.value) {
          poller.start({
            onReady: async () => {
              hasNotifiedUpdate.value = true;
              shouldReloadAllAfterUpdate.value = isLoadAllEnabled.value;
              try {
                await queryClient.invalidateQueries({ queryKey: ["get-exam-list"] });
              } catch {
                hasNotifiedUpdate.value = false;
                shouldReloadAllAfterUpdate.value = false;
              }
            },
            onFailed: () => {
              // keep silent to avoid noisy UX; next load can retry
            },
          });
        }
      }
    },
    { immediate: true },
  );

  const { isPending, isFetching, isError, error } = query;

  const fetchMoreMutation = useMutation({
    mutationFn: () => getExamList("all"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["get-exam-list", "all"] });
    },
  });

  const downloadMutation = useMutation({
    mutationFn: async ({ exam }: { exam: ExamItem }) => {
      const match = /ID=(\d+)/.exec(exam.examDetailsUrl);
      if (!match) throw new Error("Không tìm thấy mã");
      const res = await getExamDownloadLink(match[1]);
      return { examRow: exam.row, res };
    },
    onMutate: ({ exam }) => {
      downloadingRows.value = new Set([...downloadingRows.value, exam.row]);
    },
    onSuccess: ({ res }) => {
      const url = res?.data?.url;
      if (url && res?.success) {
        const a = document.createElement("a");
        a.href = url;

        if (res?.data?.isBlob) {
          a.download = res?.data?.filename || "download";
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 10000);
        } else {
          // Trigger silent download directly on the current tab for external source URLs
          const trigger = document.createElement("a");
          trigger.href = url;
          trigger.click();
        }
      }
    },
    onError: (error, variables) => {
      const isRateLimit = error instanceof HttpError && error.status === 429;
      const desc =
        error instanceof HttpError
          ? error.status === 429
            ? "Quá nhiều yêu cầu, vui lòng thử lại sau"
            : error.typeError === "NOT_FOUND"
              ? "Không tìm thấy tệp tin tải xuống"
              : error.typeError === "TIMEOUT"
                ? "Kết nối bị timeout, vui lòng thử lại"
                : error.message || "Đã xảy ra lỗi khi tải xuống"
          : error?.message || "Đã xảy ra lỗi khi tải xuống";

      const context = JSON.stringify(
        {
          error:
            error instanceof HttpError
              ? { status: error.status, typeError: error.typeError, message: error.message }
              : error?.message || String(error),
          exam: variables?.exam,
        },
        null,
        2,
      );

      errorToast.show("Lỗi", desc, context, { hideReport: isRateLimit });
    },
    onSettled: (_data, _error, { exam }) => {
      const next = new Set(downloadingRows.value);
      next.delete(exam.row);
      downloadingRows.value = next;
    },
  });

  async function fetchMore(isChecked: boolean, options?: { force?: boolean }) {
    isLoadAllEnabled.value = isChecked;

    if (isChecked) {
      if (!options?.force && examsTotal.value.length > 0) {
        exams.value = mergeExamLists(examsFrequency.value, examsTotal.value);
      } else {
        fetchingFlag.value.isFetching = true;
        try {
          const res = await fetchMoreMutation.mutateAsync();
          if (res?.data) {
            examsTotal.value = res.data;
            exams.value = mergeExamLists(examsFrequency.value, res.data);
          }
        } catch {
          errorToast.show("Lỗi", "Đã xảy ra lỗi khi tải thêm dữ liệu");
        } finally {
          fetchingFlag.value.isFetching = false;
        }
      }
    } else {
      exams.value = examsFrequency.value;
    }
  }

  function downloadFile(exam: ExamItem) {
    downloadMutation.mutate({ exam });
  }

  return {
    exams,
    isPending,
    isFetching,
    isError,
    error,
    fetchingFlag,
    downloadingRows,
    fetchMore,
    downloadFile,
    isSyncAvailable,
    isLoadAllEnabled,
  };
}
