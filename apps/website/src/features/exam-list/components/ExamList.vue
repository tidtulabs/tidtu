<script setup lang="ts">
import { h, ref, shallowRef, computed, watch, nextTick, onMounted } from "vue";
import { useDebounceFn, useMediaQuery, useLocalStorage } from "@vueuse/core";
import {
  useVueTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  getExpandedRowModel,
  getPaginationRowModel,
} from "@tanstack/vue-table";
import { rankItem } from "@tanstack/match-sorter-utils";
import type { ColumnDef, ColumnFiltersState, VisibilityState, FilterFn } from "@tanstack/vue-table";
import { useExamListData } from "../composables/useExamListData";
import { useExamListVisibility } from "../composables/useExamListVisibility";
import { useExamListTour } from "../composables/useExamListTour";
import type { ExamItem } from "../types/exam";
import { HttpError } from "../api/httpError";
import { formatExamPosition } from "../utils/formatExamPosition";
import { normalizeSearchText } from "../utils/normalizeSearchText";
import ExamListLoading from "./ExamListLoading.vue";
import ExamListToolbar from "./ExamListToolbar.vue";
import ExamListTable from "./ExamListTable.vue";
import ExamListPagination from "./ExamListPagination.vue";
import QuickBugButton from "@/components/QuickBugButton.vue";
import { useQuickBugReport } from "@/composables/useQuickBugReport";
import { toast } from "vue-sonner";
import { IconAlertTriangle, IconExternalLink } from "@tabler/icons-vue";
import { useTurnstile } from "@/composables/useTurnstile";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

declare module "@tanstack/vue-table" {
  interface FilterFns {
    fuzzy: FilterFn<unknown>;
  }
  interface FilterMeta {
    itemRank: ReturnType<typeof rankItem>;
  }
}

const fuzzyFilter: FilterFn<any> = (row, columnId, value, addMeta) => {
  const query = normalizeSearchText(value);
  if (!query) return true;
  const cell = normalizeSearchText(row.getValue(columnId));
  const itemRank = rankItem(cell, query);
  addMeta({ itemRank });
  return itemRank.passed;
};

const isDesktop = useMediaQuery("(min-width: 768px)");

const currentUrl = window.location.href;

const newPaginationSeen = useLocalStorage("examlist:newPaginationSeen", false);

const {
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
} = useExamListData();

const {
  columnVisibility,
  showUploadDateOnMobile,
  showPageOnMobile,
  showPagination,
  pageSize,
  setPageSize,
  toggleUploadDate,
  togglePage,
  togglePagination,
} = useExamListVisibility();

const { startTour, highlightNewPagination, hasSeen } = useExamListTour();

const tourAutoStarted = shallowRef(false);
watch(
  [isPending, exams],
  ([pending, data]) => {
    if (tourAutoStarted.value || pending || data.length === 0) return;
    tourAutoStarted.value = true;
    if (!hasSeen) {
      setTimeout(() => startTour(), 500);
    } else if (!newPaginationSeen.value) {
      setTimeout(() => highlightNewPagination(), 500);
    }
  },
  { immediate: true },
);

function onTogglePagination(checked: boolean) {
  togglePagination(checked);
  newPaginationSeen.value = true;
}

const globalFilter = shallowRef("");
const searchInput = shallowRef("");

const commitSearch = useDebounceFn((value: string) => {
  globalFilter.value = normalizeSearchText(value);
}, 200);

function syncSearchQuery(value: string) {
  const url = new URL(window.location.href);
  if (value) url.searchParams.set("q", value);
  else url.searchParams.delete("q");
  const next = url.pathname + url.search + url.hash;
  const current = window.location.pathname + window.location.search + window.location.hash;
  if (next !== current) window.history.replaceState(window.history.state, "", next);
}

function onSearchInput(value: string) {
  searchInput.value = value;
  const normalized = normalizeSearchText(value);
  if (!normalized) {
    globalFilter.value = "";
    table.setPageIndex(0);
    syncSearchQuery("");
    return;
  }
  commitSearch(value);
  table.setPageIndex(0);
  syncSearchQuery(normalized);
}

function clearSearch() {
  searchInput.value = "";
  globalFilter.value = "";
  table.setPageIndex(0);
  syncSearchQuery("");
}

onMounted(() => {
  const q = new URLSearchParams(window.location.search).get("q")?.trim() ?? "";
  if (!q) return;
  searchInput.value = q;
  globalFilter.value = normalizeSearchText(q);
});

const columnFilters = shallowRef<ColumnFiltersState>([]);

const columns: ColumnDef<ExamItem>[] = [
  {
    accessorKey: "examTitle",
    header: "Tên môn học",
    cell: ({ row }) => {
      const text = row.getValue("examTitle");
      return h("div", { class: "flex gap-2 items-start min-w-0" }, [
        h(
          "span",
          { class: "font-medium text-foreground break-words min-w-0 flex-1" },
          text as string,
        ),
      ]);
    },
  },
  {
    id: "page",
    accessorFn: (row) => formatExamPosition(row.pagination, row.row),
    header: "Số trang",
    cell: ({ row }) =>
      h("div", { class: "flex items-center gap-2 text-foreground text-sm" }, [
        h("span", row.getValue("page") as string),
        row.original.examDetailsUrl
          ? h(
              "a",
              {
                href: row.original.examDetailsUrl,
                target: "_blank",
                rel: "noopener noreferrer",
                class:
                  "inline-flex text-primary/85 hover:text-primary hover:scale-125 transition-transform ease-in-out",
                "aria-label": "Mở chi tiết danh sách thi",
                title: "Mở chi tiết danh sách thi",
                onClick: (e: Event) => e.stopPropagation(),
              },
              [h(IconExternalLink, { class: "h-3.5 w-3.5" })],
            )
          : null,
      ]),
  },
  {
    accessorKey: "uploadDate",
    header: "Ngày tải lên",
    cell: ({ row }) =>
      h(
        "div",
        { class: "capitalize text-foreground text-sm" },
        row.getValue("uploadDate") as string,
      ),
  },
  {
    accessorKey: "isNew",
  },
  {
    accessorKey: "examDetailsUrl",
    header: () => [
      h("span", { class: "lg:hidden" }, "T.Xuống"),
      h("span", { class: "hidden lg:inline" }, "Tải xuống"),
    ],
    cell: () => null,
  },
];

function valueUpdater<T>(updaterOrValue: T | ((prev: T) => T), currentValue: T): T {
  return typeof updaterOrValue === "function"
    ? (updaterOrValue as (prev: T) => T)(currentValue)
    : updaterOrValue;
}

const table = useVueTable({
  data: exams,
  columns,
  filterFns: { fuzzy: fuzzyFilter },
  globalFilterFn: "fuzzy",
  getCoreRowModel: getCoreRowModel(),
  getSortedRowModel: getSortedRowModel(),
  getFilteredRowModel: getFilteredRowModel(),
  getExpandedRowModel: getExpandedRowModel(),
  getPaginationRowModel: getPaginationRowModel(),
  initialState: {
    pagination: { pageSize: 15 },
  },
  onColumnFiltersChange: (updaterOrValue) => {
    columnFilters.value = valueUpdater(updaterOrValue, columnFilters.value);
  },
  onGlobalFilterChange: (updaterOrValue) => {
    globalFilter.value = valueUpdater(updaterOrValue, globalFilter.value);
  },
  onColumnVisibilityChange: (updaterOrValue) => {
    columnVisibility.value = valueUpdater(updaterOrValue, columnVisibility.value);
  },
  state: {
    get columnFilters() {
      return columnFilters.value;
    },
    get globalFilter() {
      return globalFilter.value;
    },
    get columnVisibility() {
      return columnVisibility.value;
    },
  },
});

const filteredRowCount = computed(() => table.getFilteredRowModel().rows.length);

watch(
  [isDesktop, filteredRowCount, exams, showPagination, pageSize],
  ([, , , showPaging, size], prev) => {
    if (!showPaging) {
      table.setPageSize(exams.value.length || 10);
      return;
    }

    const normalized = Math.max(1, Math.floor(Number(size) || 15));
    const current = table.getState().pagination.pageSize;
    if (current !== normalized) table.setPageSize(normalized);

    const prevSize = prev?.[4];
    if (prev && prevSize !== size) table.setPageIndex(0);
  },
  { immediate: true },
);
const bugReportContext = computed(() => {
  if (!isSyncAvailable.value) {
    return {
      message: "Không thể kết nối đến máy chủ Đào tạo (DTU)",
      details:
        "Người dùng báo lỗi do gặp cảnh báo gián đoạn kết nối tới máy chủ Đào tạo (https://pdaotao.duytan.edu.vn/EXAM_LIST). Hệ thống đã tự chuyển sang dùng dữ liệu dự phòng.",
      page: currentUrl,
    };
  }
  const err = error.value;
  if (!err) return { message: "Không xác định lỗi", page: currentUrl };

  const message =
    err instanceof HttpError
      ? err.message
      : (err as any).message || "Có lỗi xảy ra khi tải dữ liệu";
  const details =
    err instanceof HttpError
      ? JSON.stringify(
          { status: err.status, typeError: err.typeError, message: err.message },
          null,
          2,
        )
      : (err as any).stack || String(err);

  return {
    message,
    details,
    page: currentUrl,
  };
});

const { report: sendBugReport, isSending: isSendingBug } = useQuickBugReport();
const isReportDialogOpen = ref(false);
const {
  turnstileContainer,
  turnstileToken,
  render: renderTurnstile,
  reset: resetTurnstile,
  remove: removeTurnstile,
} = useTurnstile();
const lastReportTime = useLocalStorage("examlist:lastReportTime", 0);

async function handleReportBug() {
  const now = Date.now();
  const COOLDOWN = 3600000; // 1 hour in ms
  if (now - lastReportTime.value < COOLDOWN) {
    const waitMin = Math.ceil((COOLDOWN - (now - lastReportTime.value)) / 60000);
    toast.warning("Bạn đã gửi báo cáo này rồi", {
      description: `Vui lòng thử lại sau ${waitMin} phút.`,
    });
    return;
  }

  isReportDialogOpen.value = true;
  await nextTick();
  renderTurnstile();
}

async function submitBugWithVerification() {
  if (!turnstileToken.value) {
    toast.warning("Xác minh chưa hoàn thành", {
      description: "Vui lòng hoàn thành xác minh bảo mật.",
    });
    return;
  }

  try {
    const context = {
      ...bugReportContext.value,
      turnstileToken: turnstileToken.value,
    };
    const success = await sendBugReport(context);
    if (success) {
      lastReportTime.value = Date.now();
      isReportDialogOpen.value = false;
      removeTurnstile();
    } else {
      resetTurnstile();
    }
  } catch {
    resetTurnstile();
  }
}
</script>

<template>
  <div v-if="isPending">
    <ExamListLoading />
  </div>
  <div
    v-else-if="isError"
    class="flex-1 flex flex-col items-center justify-center gap-4 px-4 py-16 text-center"
  >
    <template v-if="(error as any)?.status === 429">
      <p class="text-destructive text-2xl sm:text-3xl">Quá nhiều yêu cầu</p>
      <p class="text-muted-foreground text-sm">Vui lòng thử lại sau!</p>
    </template>
    <template v-else>
      <p class="text-destructive text-2xl sm:text-3xl">Có lỗi xảy ra</p>
      <p class="text-muted-foreground text-sm max-w-md break-words">Vui lòng thử lại sau!</p>
      <QuickBugButton :context="bugReportContext" />
    </template>
  </div>
  <div v-else class="flex flex-col flex-1 gap-0 w-full min-h-0 min-w-0">
    <div
      v-if="!isSyncAvailable"
      class="mx-2 mt-2 px-4 py-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 text-xs sm:text-sm flex items-start sm:items-center gap-3 animate-pulse-subtle shrink-0"
    >
      <IconAlertTriangle
        class="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0"
      />
      <div class="flex-1 leading-normal text-xs sm:text-sm">
        <span class="font-semibold block sm:inline">Máy chủ Đào tạo gián đoạn:</span>
        <span class="opacity-90">
          Đang hiển thị dữ liệu dự phòng. Bạn có thể xem trực tiếp tại trang
        </span>
        <a
          href="https://pdaotao.duytan.edu.vn/EXAM_LIST"
          target="_blank"
          rel="noopener noreferrer"
          class="underline underline-offset-2 hover:text-amber-900 dark:hover:text-amber-100 font-semibold transition-colors whitespace-nowrap"
          >Đào tạo Duy Tân</a
        >
        <span class="opacity-90"> hoặc </span>
        <button
          type="button"
          @click="handleReportBug"
          :disabled="isSendingBug"
          class="underline underline-offset-2 hover:text-amber-900 dark:hover:text-amber-100 font-semibold transition-colors whitespace-nowrap cursor-pointer"
        >
          {{ isSendingBug ? "đang gửi..." : "báo lỗi hệ thống" }}
        </button>
        <span class="opacity-90"> nếu app gặp sự cố.</span>
      </div>
    </div>

    <ExamListToolbar
      class="shrink-0"
      :search="searchInput"
      :is-fetching-all="fetchingFlag.isFetching"
      :pagination-count="exams[exams.length - 1]?.pagination || 0"
      :total-count="exams.length"
      :filtered-count="filteredRowCount"
      :is-load-all-enabled="isLoadAllEnabled"
      :show-upload-date="columnVisibility.uploadDate !== false"
      :show-page="columnVisibility.page !== false"
      :show-pagination="showPagination"
      :page-size="pageSize"
      @update:search="onSearchInput"
      @clear-search="clearSearch"
      @toggle:load-all="fetchMore"
      @toggle:upload-date="toggleUploadDate"
      @toggle:page="togglePage"
      @toggle:pagination="onTogglePagination"
      @update:page-size="setPageSize"
      @tour="startTour"
    />

    <div class="flex flex-col gap-4 w-full min-w-0 flex-1 min-h-0 px-2 pt-3 pb-4 md:pb-6">
      <ExamListTable
        :table="table"
        :is-fetching-all="fetchingFlag.isFetching"
        :downloading-rows="downloadingRows"
        :search-query="searchInput"
        :show-upload-date-on-mobile="showUploadDateOnMobile"
        :show-page-on-mobile="showPageOnMobile"
        @download="downloadFile"
        @clear-search="clearSearch"
      />
    </div>

    <ExamListPagination
      v-if="showPagination"
      class="sticky bottom-0 z-10 shrink-0 bg-background/85 backdrop-blur-xl backdrop-saturate-150 supports-[backdrop-filter]:bg-background/60"
      :table="table"
      :show-pagination="showPagination"
    />
  </div>

  <Dialog v-model:open="isReportDialogOpen">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Xác minh bảo mật</DialogTitle>
        <DialogDescription>
          Vui lòng hoàn thành xác minh Cloudflare Turnstile để gửi báo cáo lỗi.
        </DialogDescription>
      </DialogHeader>
      <div class="flex items-center justify-center py-4">
        <div ref="turnstileContainer"></div>
      </div>
      <DialogFooter class="sm:justify-end gap-2">
        <Button type="button" variant="outline" @click="isReportDialogOpen = false"> Hủy </Button>
        <Button
          type="button"
          :disabled="!turnstileToken || isSendingBug"
          @click="submitBugWithVerification"
        >
          {{ isSendingBug ? "Đang gửi..." : "Xác nhận gửi" }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
