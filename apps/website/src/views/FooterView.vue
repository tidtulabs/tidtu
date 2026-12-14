<script setup lang="ts">
import { RouterLink } from "vue-router";
import { IconBrandFacebook } from "@tabler/icons-vue";
</script>

<template>
  <footer
    class="border-t border-border/60 px-4 py-4 text-xs text-muted-foreground shrink-0 sm:text-sm"
  >
    <div
      class="mx-auto flex w-full max-w-screen-2xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div class="space-y-1 sm:flex sm:items-center sm:gap-2 sm:space-y-0">
        <p>© 2026 ngtuonghy</p>
        <p class="text-muted-foreground/80">Không phải website chính thức của DTU</p>
      </div>

      <nav class="flex flex-wrap items-center gap-x-4 gap-y-2" aria-label="Liên kết chân trang">
        <RouterLink to="/pdaotao/danh-sach-thi" class="transition-colors hover:text-foreground">
          Danh sách thi
        </RouterLink>
        <RouterLink to="/pdaotao/gop-y-bao-loi" class="transition-colors hover:text-foreground">
          Góp ý & Báo lỗi
        </RouterLink>
        <a
          href="https://www.facebook.com/ngtuonghy"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Facebook ngtuonghy"
          class="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
        >
          <IconBrandFacebook class="h-4 w-4" aria-hidden="true" />
          <span>Facebook</span>
        </a>
      </nav>
    </div>
  </footer>
</template>
