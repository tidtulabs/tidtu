<script setup lang="ts">
import { useHead } from "@unhead/vue";
import ExamList from "../components/ExamList.vue";

const pageUrl = "https://tidtu.pages.dev/pdaotao/danh-sach-thi";
const pageTitle = "Danh sách thi DTU - Phòng Đào tạo Duy Tân (PDAOTAO) | TIDTU";
const pageDescription =
  "Tra cứu danh sách thi DTU, danh sach thi DTU từ Phòng Đào tạo Đại học Duy Tân (PDAOTAO). Xem và tải đề thi, tìm nhanh theo môn học, mã thi.";

useHead({
  title: pageTitle,
  meta: [
    { name: "description", content: pageDescription },
    {
      name: "keywords",
      content:
        "danh sách thi dtu, pdaotao dtu, phòng đào tạo dtu, phong dao tao dtu, đề thi dtu, danh sach thi dtu",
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
            name: "Không tìm thấy đề thi thì phải làm sao?",
            acceptedAnswer: {
              "@type": "Answer",
              text: 'Đề thi thường được Phòng Đào tạo cập nhật gần thời điểm thi. Nếu chưa thấy, bạn có thể thử tìm theo mã môn/tên môn, bật "Tải tất cả" để đồng bộ thêm dữ liệu hoặc quay lại sau.',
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
    <h1 class="sr-only">
      Danh sách thi DTU - Tra cứu đề thi Phòng Đào tạo (PDAOTAO) Đại học Duy Tân
    </h1>
    <ExamList />

    <section class="shrink-0 px-2 pb-6 pt-4">
      <div class="max-w-3xl">
        <h2 class="text-sm font-semibold text-foreground">Câu hỏi thường gặp</h2>
        <dl class="mt-4 space-y-5">
          <div>
            <dt class="text-sm font-medium text-foreground">
              Không tìm thấy đề thi thì phải làm sao?
            </dt>
            <dd class="mt-1.5 text-sm leading-6 text-muted-foreground">
              Đề thi thường được Phòng Đào tạo cập nhật gần thời điểm thi. Nếu chưa thấy, bạn có thể
              thử tìm theo mã môn/tên môn, bật "Tải tất cả" để đồng bộ thêm dữ liệu hoặc quay lại
              sau.
            </dd>
          </div>
          <div>
            <dt class="text-sm font-medium text-foreground">Danh sách thi DTU lấy từ đâu?</dt>
            <dd class="mt-1.5 text-sm leading-6 text-muted-foreground">
              Dữ liệu được tổng hợp từ hệ thống Phòng Đào tạo Đại học Duy Tân
              (pdaotao.duytan.edu.vn) để bạn tra cứu thuận tiện hơn.
            </dd>
          </div>
          <div>
            <dt class="text-sm font-medium text-foreground">
              Đây có phải trang chính thức của Phòng Đào tạo DTU không?
            </dt>
            <dd class="mt-1.5 text-sm leading-6 text-muted-foreground">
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
