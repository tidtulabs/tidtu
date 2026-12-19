<script setup lang="ts">
import { ref, watch } from "vue";
import {
  IconAdjustmentsHorizontal,
  IconHelpCircle,
  IconLayoutListFilled,
  IconListNumbers,
  IconX,
} from "@tabler/icons-vue";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

const props = defineProps<{
  search: string;
  isFetchingAll: boolean;
  totalCount: number;
  filteredCount: number;
  isLoadAllEnabled: boolean;
  showUploadDate: boolean;
  showPage: boolean;
  showPagination: boolean;
  pageSize: number;
}>();

const emit = defineEmits<{
  "update:search": [value: string];
  "clear-search": [];
  "toggle:loadAll": [value: boolean];
  "toggle:uploadDate": [value: boolean];
  "toggle:page": [value: boolean];
  "toggle:pagination": [value: boolean];
  "update:pageSize": [value: number];
  tour: [];
}>();

const pageSizeInput = ref(String(props.pageSize));

watch(
  () => props.pageSize,
  (value) => {
    pageSizeInput.value = String(value);
  },
);

function commitPageSize() {
  const n = Math.floor(Number(pageSizeInput.value));
  const next = Number.isFinite(n) && n >= 1 ? Math.min(n, 500) : 15;
  pageSizeInput.value = String(next);
  if (next !== props.pageSize) emit("update:pageSize", next);
}
</script>

<template>
  <div
    class="sticky top-14 z-30 flex flex-col lg:flex-row lg:items-center justify-between gap-1.5 py-3 px-2 bg-background relative before:absolute before:content-[''] before:inset-x-2 before:bottom-0 before:h-px before:bg-border"
  >
    <div class="relative w-full lg:max-w-md min-w-0" data-tour="search-input">
      <Input
        id="search"
        type="text"
        inputmode="search"
        enterkeyhint="search"
        aria-label="Tìm kiếm"
        placeholder="Tìm kiếm mã thi, môn học..."
        class="pl-9 pr-8 w-full bg-background h-9 text-sm"
        :model-value="search"
        @update:model-value="emit('update:search', $event as string)"
        @keydown.enter="($event.target as HTMLInputElement)?.blur()"
      />
      <span class="absolute start-0 inset-y-0 flex items-center justify-center px-3">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          stroke-width="1.5"
          stroke="currentColor"
          class="size-4 text-muted-foreground"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
          />
        </svg>
      </span>
      <button
        v-if="search"
        @click="emit('clear-search')"
        class="absolute end-0 inset-y-0 flex items-center justify-center px-2.5 text-muted-foreground hover:text-foreground transition-colors"
        aria-label="Xóa nội dung tìm kiếm"
      >
        <IconX class="w-4 h-4" />
      </button>
    </div>

    <div
      class="flex items-center justify-between gap-1.5 xs:gap-2 sm:gap-4 text-sm w-full lg:w-auto lg:justify-end flex-nowrap max-[359px]:flex-wrap shrink-0"
    >
      <div class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 lg:flex-nowrap lg:gap-3">
        <div class="flex items-center gap-2 sm:gap-3" data-tour="load-all-toggle">
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger class="flex items-center gap-2">
                <Switch
                  id="term"
                  class="scale-90 sm:scale-100"
                  :model-value="isLoadAllEnabled"
                  :disabled="isFetchingAll"
                  @update:model-value="emit('toggle:loadAll', $event)"
                />
                <Label
                  for="term"
                  class="cursor-pointer font-medium text-foreground text-xs sm:text-sm whitespace-nowrap"
                >
                  Tải tất cả
                </Label>
              </TooltipTrigger>
              <TooltipContent>
                <p v-if="isLoadAllEnabled">Đang dùng toàn bộ dữ liệu đã tải để tìm kiếm/lọc</p>
                <p v-else>Bật để tải tất cả danh sách thi</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>

          <div
            class="flex items-center gap-2 text-muted-foreground shrink-0 h-8"
            data-tour="pagination-badge"
          >
            <span
              class="sm:hidden inline-flex items-center gap-1.5 bg-muted px-2.5 py-0.5 rounded-full text-[10px] font-semibold border h-6 shrink-0 transition-all duration-300"
              :class="
                isFetchingAll
                  ? 'border-primary bg-primary/5 text-primary animate-pulse'
                  : 'border-border text-muted-foreground'
              "
            >
              <span v-if="search.trim()">{{ filteredCount }}/{{ totalCount }} ds</span>
              <span v-else>Đã đồng bộ {{ totalCount }} ds</span>
            </span>
            <span
              class="hidden sm:inline-flex items-center gap-1.5 bg-muted px-3 py-1 rounded-full text-xs font-medium border h-7 shrink-0 transition-all duration-300"
              :class="
                isFetchingAll
                  ? 'border-primary bg-primary/5 text-primary animate-pulse'
                  : 'border-border text-muted-foreground'
              "
            >
              <span v-if="search.trim()" class="lg:hidden"
                >{{ filteredCount }}/{{ totalCount }}</span
              >
              <span v-else class="lg:hidden">Đã đồng bộ {{ totalCount }} danh sách</span>
              <span v-if="search.trim()" class="hidden lg:inline"
                >Hiển thị {{ filteredCount }}/{{ totalCount }} kết quả</span
              >
              <span v-else class="hidden lg:inline">Đã đồng bộ {{ totalCount }} danh sách</span>
            </span>
          </div>
        </div>
      </div>

      <div class="flex w-full items-center justify-end gap-1.5 xs:w-auto" data-tour="view-options">
        <div class="relative">
          <button
            type="button"
            class="h-9 w-9 inline-flex items-center justify-center rounded-md border border-border bg-background hover:bg-muted shrink-0 text-muted-foreground transition-colors"
            :aria-label="showPagination ? 'Tắt phân trang' : 'Bật phân trang'"
            :aria-pressed="showPagination"
            data-tour="pagination-toggle"
            @click="emit('toggle:pagination', !showPagination)"
          >
            <IconListNumbers v-if="showPagination" class="w-4 h-4" />
            <IconLayoutListFilled v-else class="w-4 h-4" />
          </button>
        </div>

        <Popover>
          <PopoverTrigger as-child>
            <Button
              variant="outline"
              size="icon"
              class="h-9 w-9 rounded-md border border-border bg-background hover:bg-muted shrink-0"
              aria-label="Cấu hình hiển thị"
              data-tour="display-config"
            >
              <IconAdjustmentsHorizontal class="w-4 h-4 text-muted-foreground" />
            </Button>
          </PopoverTrigger>
          <PopoverContent class="w-56 p-3" align="end">
            <div class="space-y-3">
              <h4 class="font-bold text-[10px] uppercase tracking-wider text-muted-foreground">
                Cấu hình hiển thị
              </h4>
              <div class="flex items-center justify-between gap-2">
                <Label for="toggle-date" class="text-xs font-medium text-foreground cursor-pointer"
                  >Ngày tải lên</Label
                >
                <Switch
                  id="toggle-date"
                  class="scale-75 origin-right"
                  :model-value="showUploadDate"
                  @update:model-value="emit('toggle:uploadDate', $event)"
                />
              </div>
              <div class="flex items-center justify-between gap-2">
                <Label for="toggle-page" class="text-xs font-medium text-foreground cursor-pointer"
                  >Số trang</Label
                >
                <Switch
                  id="toggle-page"
                  class="scale-75 origin-right"
                  :model-value="showPage"
                  @update:model-value="emit('toggle:page', $event)"
                />
              </div>

              <div class="space-y-1">
                <div class="flex items-center justify-between gap-2">
                  <Label
                    for="page-size"
                    class="text-xs font-medium cursor-pointer"
                    :class="showPagination ? 'text-foreground' : 'text-muted-foreground'"
                    >Số dòng/trang</Label
                  >
                  <Input
                    id="page-size"
                    v-model="pageSizeInput"
                    type="text"
                    inputmode="numeric"
                    placeholder="15"
                    class="h-7 w-14 rounded-md px-1 text-center text-xs tabular-nums shadow-none"
                    :disabled="!showPagination"
                    @change="commitPageSize"
                    @keydown.enter.prevent="commitPageSize"
                    @blur="commitPageSize"
                  />
                </div>
                <p v-if="!showPagination" class="text-[10px] leading-tight text-muted-foreground">
                  Bật phân trang để áp dụng
                </p>
              </div>
            </div>
          </PopoverContent>
        </Popover>

        <Button
          variant="ghost"
          size="icon"
          class="h-9 w-9 rounded-md border border-border bg-background hover:bg-muted shrink-0"
          data-tour="help-button"
          aria-label="Hướng dẫn"
          @click="emit('tour')"
        >
          <IconHelpCircle class="w-4 h-4 text-muted-foreground" />
        </Button>
      </div>
    </div>
  </div>
</template>
