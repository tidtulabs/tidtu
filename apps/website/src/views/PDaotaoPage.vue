<script setup lang="ts">
import { useHead } from "@unhead/vue";
import { RouterLink } from "vue-router";
import { IconBook, IconChevronRight, IconMessageReport } from "@tabler/icons-vue";

const pageUrl = "https://tidtu.pages.dev/pdaotao";
const pageTitle = "Phòng Đào tạo DTU (PDAOTAO) - Tiện ích tra cứu | TIDTU";
const pageDescription =
  "Tiện ích PDAOTAO DTU: tra cứu Phòng Đào tạo Đại học Duy Tân, xem danh sách thi DTU, tìm và tải đề thi nhanh. Hỗ trợ sinh viên DTU tra cứu thông tin pdaotao dễ dàng.";

useHead({
  title: pageTitle,
  meta: [
    { name: "description", content: pageDescription },
    {
      name: "keywords",
      content:
        "pdaotao dtu, phòng đào tạo dtu, phong dao tao dtu, phòng đào tạo đại học duy tân, tiện ích dtu",
    },
    { property: "og:title", content: pageTitle },
    { property: "og:description", content: pageDescription },
    { property: "og:url", content: pageUrl },
    { property: "og:type", content: "website" },
    { name: "twitter:title", content: pageTitle },
    { name: "twitter:description", content: pageDescription },
  ],
  link: [{ rel: "canonical", href: pageUrl }],
  script: [
    {
      type: "application/ld+json",
      innerHTML: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "WebPage",
        name: "Phòng Đào tạo DTU (PDAOTAO)",
        url: pageUrl,
        description: pageDescription,
        inLanguage: "vi",
        isPartOf: {
          "@type": "WebSite",
          name: "TIDTU",
          url: "https://tidtu.pages.dev",
        },
      }),
    },
    {
      type: "application/ld+json",
      innerHTML: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Trang chủ", item: "https://tidtu.pages.dev/" },
          { "@type": "ListItem", position: 2, name: "Phòng Đào tạo DTU", item: pageUrl },
        ],
      }),
    },
    {
      type: "application/ld+json",
      innerHTML: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: [
          {
            "@type": "Question",
            name: "PDAOTAO DTU là gì?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "PDAOTAO DTU là hệ thống Phòng Đào tạo Đại học Duy Tân. TIDTU cung cấp tiện ích giúp sinh viên tra cứu thông tin từ Phòng Đào tạo DTU nhanh hơn.",
            },
          },
          {
            "@type": "Question",
            name: "Xem danh sách thi DTU ở đâu?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Bạn có thể vào mục Danh sách thi DTU trên TIDTU để tra cứu danh sách thi theo mã thi, môn học và tải đề thi từ Phòng Đào tạo Duy Tân.",
            },
          },
          {
            "@type": "Question",
            name: "Có thể tra cứu đề thi Phòng Đào tạo DTU trên TIDTU không?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Có. TIDTU hỗ trợ tra cứu danh sách thi và tải đề thi từ nguồn dữ liệu Phòng Đào tạo Đại học Duy Tân (pdaotao.duytan.edu.vn).",
            },
          },
          {
            "@type": "Question",
            name: "TIDTU có phải trang chính thức của Phòng Đào tạo DTU không?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Không. TIDTU là công cụ tiện ích hỗ trợ sinh viên, không phải website chính thức của Phòng Đào tạo Đại học Duy Tân.",
            },
          },
        ],
      }),
    },
  ],
});

const tools = [
  {
    title: "Danh sách thi DTU",
    description:
      "Tra cứu danh sách thi từ Phòng Đào tạo Đại học Duy Tân (pdaotao), tìm theo môn học/mã thi và tải đề thi.",
    to: "/pdaotao/danh-sach-thi",
    icon: IconBook,
  },
  {
    title: "Góp ý & Báo lỗi",
    description: "Gửi góp ý hoặc báo lỗi để cải thiện tiện ích TIDTU.",
    to: "/pdaotao/gop-y-bao-loi",
    icon: IconMessageReport,
  },
];
</script>

<template>
  <div class="w-full min-w-0 px-2 py-5 md:py-8">
    <div class="max-w-3xl">
      <h1 class="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
        Phòng Đào tạo DTU (PDAOTAO)
      </h1>
      <p class="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground md:text-base">
        Tiện ích hỗ trợ sinh viên Đại học Duy Tân tra cứu thông tin Phòng Đào tạo (PDAOTAO DTU), gồm
        danh sách thi DTU và kênh góp ý/báo lỗi.
      </p>
    </div>

    <div class="mt-8 max-w-3xl">
      <h2 class="text-sm font-semibold text-foreground">Công cụ</h2>
      <div
        class="mt-3 divide-y divide-border/70 overflow-hidden rounded-xl border border-border bg-background"
      >
        <RouterLink
          v-for="tool in tools"
          :key="tool.to"
          :to="tool.to"
          class="group flex items-start gap-4 px-4 py-4 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          <div
            class="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
          >
            <component :is="tool.icon" class="h-5 w-5" aria-hidden="true" />
          </div>
          <div class="min-w-0 flex-1">
            <p
              class="text-sm font-semibold text-foreground transition-colors group-hover:text-primary"
            >
              {{ tool.title }}
            </p>
            <p class="mt-1 text-sm leading-6 text-muted-foreground">
              {{ tool.description }}
            </p>
          </div>
          <IconChevronRight
            class="mt-2 h-4 w-4 shrink-0 text-muted-foreground/70 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
            aria-hidden="true"
          />
        </RouterLink>
      </div>
    </div>

    <section class="mt-10 max-w-3xl">
      <h2 class="text-sm font-semibold text-foreground">Câu hỏi thường gặp</h2>
      <dl class="mt-4 space-y-5">
        <div>
          <dt class="text-sm font-medium text-foreground">PDAOTAO DTU là gì?</dt>
          <dd class="mt-1 text-sm leading-6 text-muted-foreground">
            PDAOTAO DTU là hệ thống Phòng Đào tạo Đại học Duy Tân. TIDTU là tiện ích hỗ trợ sinh
            viên tra cứu thông tin từ Phòng Đào tạo DTU nhanh hơn.
          </dd>
        </div>
        <div>
          <dt class="text-sm font-medium text-foreground">Xem danh sách thi DTU ở đâu?</dt>
          <dd class="mt-1 text-sm leading-6 text-muted-foreground">
            Vào mục
            <RouterLink
              class="underline underline-offset-2 hover:text-foreground"
              to="/pdaotao/danh-sach-thi"
              >Danh sách thi DTU</RouterLink
            >
            để tra cứu danh sách thi theo mã thi, môn học và tải đề thi từ Phòng Đào tạo Duy Tân.
          </dd>
        </div>
        <div>
          <dt class="text-sm font-medium text-foreground">
            Có thể tra cứu đề thi Phòng Đào tạo DTU trên TIDTU không?
          </dt>
          <dd class="mt-1 text-sm leading-6 text-muted-foreground">
            Có. TIDTU hỗ trợ tra cứu danh sách thi và tải đề thi từ nguồn dữ liệu Phòng Đào tạo Đại
            học Duy Tân (pdaotao.duytan.edu.vn).
          </dd>
        </div>
        <div>
          <dt class="text-sm font-medium text-foreground">
            TIDTU có phải trang chính thức của Phòng Đào tạo DTU không?
          </dt>
          <dd class="mt-1 text-sm leading-6 text-muted-foreground">
            Không. TIDTU là công cụ tiện ích hỗ trợ sinh viên, không phải website chính thức của
            Phòng Đào tạo Đại học Duy Tân.
          </dd>
        </div>
      </dl>
    </section>

    <p class="mt-10 max-w-3xl text-xs leading-5 text-muted-foreground">
      Nguồn chính thức:
      <a
        class="underline underline-offset-2 hover:text-foreground"
        href="https://pdaotao.duytan.edu.vn"
        target="_blank"
        rel="noopener noreferrer"
        >pdaotao.duytan.edu.vn</a
      >. TIDTU là công cụ tiện ích, không phải trang chính thức của Phòng Đào tạo DTU.
    </p>
  </div>
</template>
