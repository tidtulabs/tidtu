<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { useMediaQuery } from "@vueuse/core";
import {
  IconChevronRight,
  IconClock,
  IconExternalLink,
  IconFileDescription,
  IconFileDownload,
  IconLoader3,
  IconSparkles,
} from "@tabler/icons-vue";
import { FlexRender } from "@tanstack/vue-table";
import type { Table as TableType } from "@tanstack/vue-table";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
  TableHead,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import type { ExamItem } from "../types/exam";
import { formatExamPosition } from "../utils/formatExamPosition";

const props = defineProps<{
  table: TableType<ExamItem>;
  isFetchingAll: boolean;
  downloadingRows: Set<number>;
  searchQuery?: string;
  showUploadDateOnMobile?: boolean;
  showPageOnMobile?: boolean;
}>();

const emit = defineEmits<{
  download: [exam: ExamItem];
  "clear-search": [];
}>();

const isCompactTable = useMediaQuery("(max-width: 1023px)");

const allowCompactScroll = computed(() => {
  if (!isCompactTable.value) return false;
  return props.showUploadDateOnMobile === true || props.showPageOnMobile === true;
});

const rows = computed(() => props.table.getRowModel().rows);
const hasActiveSearch = computed(() => (props.searchQuery ?? "").trim().length > 0);

const expandedRows = ref<Set<string>>(new Set());

function toggleRowExpand(rowId: string) {
  const next = new Set(expandedRows.value);
  if (next.has(rowId)) {
    next.delete(rowId);
  } else {
    next.add(rowId);
  }
  expandedRows.value = next;
}

function hasOutsideDetails(row: any) {
  const showDate = props.showUploadDateOnMobile === true && !!row.original.uploadDate;
  const showPage = props.showPageOnMobile === true && !!row.original.pagination;
  return showDate || showPage;
}

function hasHiddenDetails(row: any) {
  const hasHiddenDate = props.showUploadDateOnMobile !== true && !!row.original.uploadDate;
  const hasHiddenPage = props.showPageOnMobile !== true && !!row.original.pagination;
  return hasHiddenDate || hasHiddenPage;
}

function isRowExpanded(row: any) {
  return hasHiddenDetails(row) && expandedRows.value.has(row.id);
}

watch(
  () => [props.showUploadDateOnMobile, props.showPageOnMobile],
  () => {
    expandedRows.value.clear();
  },
);
</script>

<template>
  <div class="w-full flex flex-col md:flex-1 md:min-h-0 min-w-0" data-tour="exam-table">
    <div class="md:hidden flex flex-col w-full divide-y divide-border/60">
      <template v-if="rows.length || isFetchingAll">
        <div
          v-for="row in rows"
          :key="row.id"
          :class="[
            'py-2.5 px-2 flex flex-col gap-1 transition-colors select-none',
            isRowExpanded(row) ? 'bg-muted/20' : '',
            hasHiddenDetails(row) ? 'cursor-pointer hover:bg-muted/30' : '',
          ]"
          @click="hasHiddenDetails(row) && toggleRowExpand(row.id)"
        >
          <div class="flex items-center justify-between gap-3 min-w-0 w-full">
            <span
              class="font-medium text-foreground text-sm leading-snug break-words flex-1 min-w-0"
              :title="row.original.examTitle"
            >
              {{ row.original.examTitle }}
            </span>

            <div class="flex items-center gap-2 shrink-0">
              <div class="w-5 flex justify-center shrink-0">
                <IconSparkles
                  v-if="row.original.isNew"
                  class="w-4 h-4 text-amber-500 stroke-1.5 animate-pulse"
                  title="Bài thi mới cập nhật"
                />
              </div>

              <button
                type="button"
                :aria-label="`Tải xuống ${row.original.examTitle}`"
                title="Tải xuống"
                :disabled="downloadingRows.has(row.original.row)"
                @click.stop="emit('download', row.original)"
                class="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md text-primary/80 transition-transform ease-in-out hover:scale-125 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-60"
              >
                <IconLoader3
                  v-if="downloadingRows.has(row.original.row)"
                  class="h-6 w-6 animate-spin-fast pointer-events-none"
                  aria-hidden="true"
                />
                <IconFileDownload v-else class="h-6 w-6 stroke-[1.5]" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div
            v-if="
              (showUploadDateOnMobile === true && row.original.uploadDate) ||
              (showPageOnMobile === true && row.original.pagination)
            "
            class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground pl-0.5"
          >
            <span
              v-if="showUploadDateOnMobile === true && row.original.uploadDate"
              class="inline-flex items-center gap-1.5"
            >
              <IconClock class="h-3.5 w-3.5 shrink-0 text-primary/85" aria-hidden="true" />
              <span>{{ row.original.uploadDate }}</span>
            </span>
            <span
              v-if="
                showUploadDateOnMobile === true &&
                showPageOnMobile === true &&
                row.original.uploadDate &&
                row.original.pagination
              "
              class="hidden sm:inline-block h-3 w-px bg-border/70"
            ></span>
            <span
              v-if="showPageOnMobile === true && row.original.pagination"
              class="inline-flex items-center gap-1.5"
            >
              <a
                v-if="row.original.examDetailsUrl"
                :href="row.original.examDetailsUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center justify-center text-primary/85 hover:text-primary hover:scale-125 transition-transform ease-in-out"
                aria-label="Mở chi tiết danh sách thi"
                title="Mở chi tiết danh sách thi"
                @click.stop
              >
                <IconExternalLink class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </a>
              <IconFileDescription
                v-else
                class="h-3.5 w-3.5 shrink-0 text-primary/85"
                aria-hidden="true"
              />
              <span>Trang {{ formatExamPosition(row.original.pagination, row.original.row) }}</span>
            </span>
          </div>

          <div
            v-if="isRowExpanded(row)"
            class="w-full mt-1.5 p-2.5 rounded-xl bg-muted/40 border border-border/50 flex flex-wrap items-center gap-x-5 gap-y-2.5 text-xs transition-all duration-200"
          >
            <div v-if="row.original.uploadDate" class="flex items-center gap-2 min-w-0">
              <div
                class="w-6.5 h-6.5 rounded-lg bg-primary/10 flex items-center justify-center shrink-0"
              >
                <IconClock class="w-3.5 h-3.5 text-primary" />
              </div>
              <div class="flex flex-col leading-none justify-center">
                <span class="text-[10px] text-muted-foreground font-normal">Ngày tải lên</span>
                <span class="font-medium text-foreground text-xs mt-1">{{
                  row.original.uploadDate
                }}</span>
              </div>
            </div>

            <div
              v-if="row.original.uploadDate && row.original.pagination"
              class="h-6 w-px bg-border/60 hidden sm:block"
            ></div>

            <div v-if="row.original.pagination" class="flex items-center gap-2 min-w-0">
              <a
                v-if="row.original.examDetailsUrl"
                :href="row.original.examDetailsUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="w-6.5 h-6.5 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 hover:bg-primary/20 hover:scale-125 transition-transform ease-in-out"
                aria-label="Mở chi tiết danh sách thi"
                title="Mở chi tiết danh sách thi"
                @click.stop
              >
                <IconExternalLink class="w-3.5 h-3.5 text-primary" />
              </a>
              <div
                v-else
                class="w-6.5 h-6.5 rounded-lg bg-primary/10 flex items-center justify-center shrink-0"
              >
                <IconFileDescription class="w-3.5 h-3.5 text-primary" />
              </div>
              <div class="flex flex-col leading-none justify-center">
                <span class="text-[10px] text-muted-foreground font-normal">Số trang</span>
                <span class="font-medium text-foreground text-xs mt-1"
                  >Trang {{ formatExamPosition(row.original.pagination, row.original.row) }}</span
                >
              </div>
            </div>
          </div>
        </div>

        <template v-if="isFetchingAll">
          <div
            v-for="i in 3"
            :key="'skeleton-mobile-' + i"
            class="py-3 px-1 flex items-center justify-between gap-2.5"
          >
            <Skeleton class="h-4 w-3/4 rounded" />
            <Skeleton class="h-6 w-12 rounded" />
          </div>
        </template>
      </template>

      <template v-else>
        <div class="p-8 text-center text-sm text-muted-foreground">
          <template v-if="hasActiveSearch">
            <p class="font-medium text-foreground">Không tìm thấy kết quả</p>
            <p class="mt-1 text-xs">Không có danh sách nào khớp với "{{ searchQuery?.trim() }}".</p>
            <Button variant="outline" size="sm" class="mt-3 h-8" @click="emit('clear-search')">
              Xóa tìm kiếm
            </Button>
          </template>
          <template v-else>
            <p>Không có dữ liệu</p>
          </template>
        </div>
      </template>
    </div>

    <div
      class="hidden md:flex border-y border-x border-border rounded-lg bg-background flex-col w-full min-w-0"
    >
      <div class="min-w-0 w-full">
        <Table
          :class="[
            allowCompactScroll ? 'min-w-max table-fixed lg:min-w-full' : 'min-w-full table-fixed',
          ]"
        >
          <TableHeader class="border-b border-border/60 bg-muted/35">
            <TableRow
              v-for="headerGroup in table.getHeaderGroups()"
              :key="headerGroup.id"
              class="hover:bg-transparent"
            >
              <TableHead
                v-for="header in headerGroup.headers"
                :key="header.id"
                :class="[
                  'h-10 px-2 sm:px-4 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground',
                  header.column.id === 'examDetailsUrl'
                    ? 'w-20 whitespace-nowrap text-center md:w-24'
                    : header.column.id === 'examTitle'
                      ? allowCompactScroll
                        ? 'min-w-0 whitespace-normal text-left lg:min-w-0 lg:w-full'
                        : 'w-full min-w-0 whitespace-normal text-left'
                      : header.column.id === 'page'
                        ? 'w-20 whitespace-nowrap text-left lg:w-28'
                        : header.column.id === 'uploadDate'
                          ? 'w-28 whitespace-nowrap text-left lg:w-36'
                          : 'whitespace-nowrap text-left',
                ]"
              >
                <FlexRender :render="header.column.columnDef.header" :props="header.getContext()" />
              </TableHead>
            </TableRow>
          </TableHeader>

          <TableBody class="text-sm">
            <template v-if="rows.length || isFetchingAll">
              <TableRow
                v-for="row in rows"
                :key="row.id"
                class="hover:bg-muted/50 transition-colors"
              >
                <TableCell
                  v-for="cell in row.getVisibleCells()"
                  :key="cell.id"
                  :class="[
                    'py-1.5 px-2 sm:px-4 min-w-0 font-medium text-foreground',
                    cell.column.id === 'examTitle'
                      ? allowCompactScroll
                        ? 'min-w-0 whitespace-normal break-words lg:min-w-0 lg:w-full'
                        : 'w-full min-w-0 whitespace-normal break-words'
                      : '',
                    cell.column.id === 'page' ? 'w-20 lg:w-28 whitespace-nowrap' : '',
                    cell.column.id === 'uploadDate' ? 'w-28 lg:w-36 whitespace-nowrap' : '',
                    cell.column.id === 'examDetailsUrl' ? 'w-20 md:w-24 text-center' : '',
                  ]"
                >
                  <template v-if="cell.column.id === 'examDetailsUrl'">
                    <button
                      type="button"
                      :aria-label="`Tải xuống ${row.original.examTitle}`"
                      title="Tải xuống"
                      :disabled="downloadingRows.has(row.original.row)"
                      @click="emit('download', row.original)"
                      class="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-primary/80 transition-transform ease-in-out hover:scale-125 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-60"
                    >
                      <IconLoader3
                        v-if="downloadingRows.has(row.original.row)"
                        class="h-6 w-6 animate-spin-fast pointer-events-none"
                        aria-hidden="true"
                      />
                      <IconFileDownload v-else class="h-6 w-6 stroke-[1.5]" aria-hidden="true" />
                    </button>
                  </template>
                  <template v-else-if="cell.column.id === 'examTitle'">
                    <div class="flex gap-2 items-start min-w-0">
                      <span
                        class="font-medium text-foreground break-words min-w-0 flex-1"
                        :title="cell.getValue() as string"
                      >
                        {{ cell.getValue() as string }}
                      </span>
                      <IconSparkles
                        v-if="row.original.isNew"
                        class="w-4 h-4 text-amber-500 stroke-1.5 animate-pulse shrink-0 mt-0.5"
                        title="Bài thi mới cập nhật"
                      />
                    </div>
                  </template>
                  <template v-else>
                    <FlexRender :render="cell.column.columnDef.cell" :props="cell.getContext()" />
                  </template>
                </TableCell>
              </TableRow>

              <TableRow
                v-if="isFetchingAll"
                v-for="i in 3"
                :key="'skeleton-' + i"
                class="hover:bg-transparent"
              >
                <TableCell
                  v-for="column in table.getVisibleFlatColumns()"
                  :key="column.id"
                  :class="[
                    'py-1.5 px-2 sm:px-4 min-w-0',
                    column.id === 'examTitle'
                      ? allowCompactScroll
                        ? 'min-w-0 lg:min-w-0 lg:w-full'
                        : 'w-full min-w-0'
                      : '',
                    column.id === 'page' ? 'w-20 lg:w-28 whitespace-nowrap' : '',
                    column.id === 'uploadDate' ? 'w-28 lg:w-36 whitespace-nowrap' : '',
                    column.id === 'examDetailsUrl' ? 'w-20 md:w-24 text-center' : '',
                  ]"
                >
                  <Skeleton
                    :class="[
                      'h-4 animate-pulse',
                      column.id === 'examTitle' ? 'w-3/4' : 'w-12',
                      column.id === 'examDetailsUrl' ? 'h-8 w-8 rounded-md mx-auto' : 'rounded',
                    ]"
                  />
                </TableCell>
              </TableRow>
            </template>
            <template v-else>
              <TableRow>
                <TableCell
                  :colspan="table.getVisibleFlatColumns().length || table.getAllColumns().length"
                  class="h-36 text-center text-muted-foreground"
                >
                  <template v-if="hasActiveSearch">
                    <div class="flex flex-col items-center justify-center gap-1">
                      <p class="font-medium text-foreground">Không tìm thấy kết quả</p>
                      <p class="text-xs">
                        Không có danh sách nào khớp với "{{ searchQuery?.trim() }}".
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        class="mt-2 h-8"
                        @click="emit('clear-search')"
                      >
                        Xóa tìm kiếm
                      </Button>
                    </div>
                  </template>
                  <template v-else> Không có dữ liệu </template>
                </TableCell>
              </TableRow>
            </template>
          </TableBody>
        </Table>
      </div>
    </div>
  </div>
</template>
