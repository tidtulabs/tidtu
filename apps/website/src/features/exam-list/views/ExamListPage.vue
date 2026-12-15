<script setup lang="ts">
import { useHead } from "@unhead/vue";
import ExamList from "../components/ExamList.vue";

const pageUrl = "https://tidtu.pages.dev/pdaotao/danh-sach-thi";
const pageTitle = "Danh sách thi DTU - Phòng Đào tạo Duy Tân | TIDTU";
const pageDescription =
  "Tra cứu danh sách thi DTU, danh sach thi DTU từ Phòng Đào tạo Đại học Duy Tân (PDAOTAO). Xem và tải danh sách thi, tìm nhanh theo môn học, mã thi.";

useHead({
  title: pageTitle,
  meta: [
    { name: "description", content: pageDescription },
    {
      name: "keywords",
      content:
        "danh sách thi dtu, pdaotao dtu, phongdaotao dtu, phong dao tao dtu, phòng đào tạo dtu, danh sach thi dtu",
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
        name: "Danh sách thi DTU",
        url: pageUrl,
        description: pageDescription,
        inLanguage: "vi",
        isPartOf: {
          "@type": "WebSite",
          name: "TIDTU",
          url: "https://tidtu.pages.dev",
        },
        about: {
          "@type": "Organization",
          name: "Phòng Đào tạo Đại học Duy Tân",
          alternateName: "PDAOTAO DTU",
          url: "https://pdaotao.duytan.edu.vn",
        },
      }),
    },
    {
      type: "application/ld+json",
      innerHTML: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Trang chủ",
            item: "https://tidtu.pages.dev/",
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Danh sách thi DTU",
            item: pageUrl,
          },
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
            name: "Không tìm thấy danh sách thi thì phải làm sao?",
            acceptedAnswer: {
              "@type": "Answer",
              text: 'Danh sách thi thường được Phòng Đào tạo cập nhật gần thời điểm thi. Nếu chưa thấy, bạn có thể bật "Tải tất cả" để tải thêm danh sách thi, sau đó tìm lại theo mã môn hoặc tên môn.',
            },
          },
          {
            "@type": "Question",
            name: "Danh sách thi DTU lấy từ đâu?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Dữ liệu được tổng hợp từ hệ thống Phòng Đào tạo Đại học Duy Tân (pdaotao.duytan.edu.vn) để bạn tra cứu thuận tiện hơn.",
            },
          },
          {
            "@type": "Question",
            name: "Trang này có phải trang chính thức của Phòng Đào tạo DTU không?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Không. Đây là công cụ tiện ích của TIDTU giúp tra cứu danh sách thi DTU nhanh hơn. Bạn có thể xem nguồn chính thức tại pdaotao.duytan.edu.vn.",
            },
          },
        ],
      }),
    },
  ],
});
</script>
<template>
  <div class="flex flex-col flex-1 min-h-0 w-full">
    <div class="shrink-0 px-2 pt-3 pb-2">
      <h1 class="text-lg font-bold tracking-tight text-foreground sm:text-xl">Danh sách thi</h1>
      <p class="sr-only">
        Tiện ích hỗ trợ sinh viên Đại học Duy Tân tra cứu thông tin Phòng Đào tạo (PDAOTAO DTU), gồm
        danh sách thi DTU.
      </p>
    </div>
    <ExamList />

    <section class="shrink-0 border-t border-border/60 mx-2 pb-4 pt-5 sm:pb-5 sm:pt-6">
      <div class="max-w-3xl">
        <h2 class="text-sm font-semibold text-foreground sm:text-base">Câu hỏi thường gặp</h2>
        <dl class="mt-3 space-y-4 sm:mt-4 sm:space-y-5">
          <div>
            <dt class="text-[13px] font-medium leading-5 text-foreground sm:text-sm">
              Không tìm thấy danh sách thi thì phải làm sao?
            </dt>
            <dd
              class="mt-1 text-xs leading-5 text-muted-foreground sm:mt-1.5 sm:text-sm sm:leading-6"
            >
              Danh sách thi thường được Phòng Đào tạo cập nhật gần thời điểm thi. Nếu chưa thấy, bạn
              có thể bật "Tải tất cả" để tải thêm danh sách thi, sau đó tìm lại theo mã môn hoặc tên
              môn.
            </dd>
          </div>
          <div>
            <dt class="text-[13px] font-medium leading-5 text-foreground sm:text-sm">
              Danh sách thi DTU lấy từ đâu?
            </dt>
            <dd
              class="mt-1 text-xs leading-5 text-muted-foreground sm:mt-1.5 sm:text-sm sm:leading-6"
            >
              Dữ liệu được tổng hợp từ hệ thống Phòng Đào tạo Đại học Duy Tân
              (pdaotao.duytan.edu.vn) để bạn tra cứu thuận tiện hơn.
            </dd>
          </div>
          <div>
            <dt class="text-[13px] font-medium leading-5 text-foreground sm:text-sm">
              Đây có phải trang chính thức của Phòng Đào tạo DTU không?
            </dt>
            <dd
              class="mt-1 text-xs leading-5 text-muted-foreground sm:mt-1.5 sm:text-sm sm:leading-6"
            >
              Không. Đây là công cụ tiện ích của TIDTU, hỗ trợ tra cứu nhanh hơn. Nguồn chính thức:
              <a
                class="underline underline-offset-2 hover:text-foreground"
                href="https://pdaotao.duytan.edu.vn/EXAM_LIST"
                target="_blank"
                rel="noopener noreferrer"
                >pdaotao.duytan.edu.vn</a
              >.
            </dd>
          </div>
        </dl>
      </div>
    </section>
  </div>
</template>
