import { createRouter, createWebHistory } from "vue-router";
import HomePage from "@/views/HomePage.vue";
import PDaotaoLayout from "./views/PDaotaoLayout.vue";

const routes = [
  {
    path: "/",
    component: HomePage,
    meta: { title: "TIDTU" },
  },
  {
    path: "/pdaotao",
    component: PDaotaoLayout,
    children: [
      {
        path: "",
        component: () => import("@/views/PDaotaoPage.vue"),
        meta: { title: "P. Đào Tạo | TIDTU" },
      },
      {
        path: "danh-sach-thi",
        component: () => import("@/features/exam-list/views/ExamListPage.vue"),
        meta: { title: "Danh sách thi DTU | TIDTU" },
      },
      {
        path: "examlist",
        redirect: "/pdaotao/danh-sach-thi",
      },
      {
        path: "gop-y-bao-loi",
        component: () => import("@/features/feedback/components/FeedbackView.vue"),
        meta: { title: "Góp ý & Báo lỗi | TIDTU" },
      },
      {
        path: "feedback",
        redirect: "/pdaotao/gop-y-bao-loi",
      },
    ],
  },
  {
    path: "/:pathMatch(.*)*",
    component: () => import("@/views/NotFoundPage.vue"),
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

export default router;
