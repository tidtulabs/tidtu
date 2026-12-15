import "./style.css";

import { createApp } from "vue";
import { createHead } from "@unhead/vue/client";
import Clarity from "@microsoft/clarity";
import App from "./App.vue";
import router from "./router";
import VueGtag from "vue-gtag";
import { VueQueryPlugin } from "@tanstack/vue-query";

createApp(App)
  .use(createHead())
  .use(router)
  .use(VueGtag, {
    config: { id: "G-F1TX2BDFSE" },
  })
  .use(VueQueryPlugin)
  .mount("#app");

const clarityProjectId = import.meta.env.VITE_CLARITY_PROJECT_ID;
if (clarityProjectId) {
  const initClarity = () => Clarity.init(clarityProjectId);
  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(initClarity, { timeout: 3000 });
  } else {
    setTimeout(initClarity, 1500);
  }
}
