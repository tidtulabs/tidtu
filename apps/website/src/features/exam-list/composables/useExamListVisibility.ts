import { ref, onMounted, onUnmounted } from "vue";
import { useLocalStorage, useMediaQuery } from "@vueuse/core";
import type { VisibilityState } from "@tanstack/vue-table";

const COMPACT_TABLE_QUERY = "(max-width: 1023px)";

export const PAGE_SIZE_PRESETS = [5, 10, 15, 20, 30, 50] as const;

function normalizePageSize(value: unknown): number {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n < 1) return 15;
  return Math.min(n, 500);
}

export function useExamListVisibility() {
  const isDesktop = useMediaQuery("(min-width: 768px)");

  const columnVisibility = ref<VisibilityState>({
    examTitle: true,
    examDetailsUrl: true,
    uploadDate: true,
    isNew: false,
    page: true,
  });

  const showUploadDateOnMobile = useLocalStorage("examlist:showUploadDateOnMobile", true);
  const showPageOnMobile = useLocalStorage("examlist:showPageOnMobile", true);
  const showPagination = useLocalStorage("examlist:showPagination", isDesktop.value);
  const pageSize = useLocalStorage<number>("examlist:pageSize", 15);

  function setPageSize(value: unknown) {
    pageSize.value = normalizePageSize(value);
  }

  function toggleUploadDate(checked: boolean) {
    showUploadDateOnMobile.value = checked;
    columnVisibility.value = { ...columnVisibility.value, uploadDate: checked };
  }

  function togglePage(checked: boolean) {
    showPageOnMobile.value = checked;
    columnVisibility.value = { ...columnVisibility.value, page: checked };
  }

  function togglePagination(checked: boolean) {
    showPagination.value = checked;
  }

  function updateColumnVisibility() {
    const isCompact = window.matchMedia(COMPACT_TABLE_QUERY).matches;
    if (isCompact) {
      columnVisibility.value = {
        ...columnVisibility.value,
        uploadDate: showUploadDateOnMobile.value,
        page: showPageOnMobile.value,
      };
    } else {
      columnVisibility.value = {
        ...columnVisibility.value,
        uploadDate: true,
        page: true,
      };
    }
  }

  onMounted(() => {
    updateColumnVisibility();
    window.addEventListener("resize", updateColumnVisibility);
  });

  onUnmounted(() => {
    window.removeEventListener("resize", updateColumnVisibility);
  });

  return {
    columnVisibility,
    showUploadDateOnMobile,
    showPageOnMobile,
    showPagination,
    pageSize,
    setPageSize,
    toggleUploadDate,
    togglePage,
    togglePagination,
  };
}
