import { Hono, HonoRequest } from "hono";
import { cors } from "hono/cors";
import router from "routes";
import pdaotaoV2 from "v2/pdaotao.route";

const app = new Hono<{ Bindings: CloudflareBindings }>();

app.use("*", async (c, next) => {
  const corsMiddlewareHandler = cors({
    origin:
      c.env.NODE_ENV === "dev"
        ? (origin) => origin || c.env.CORS_ORIGIN || "https://tidtu.pages.dev"
        : c.env.CORS_ORIGIN || "https://tidtu.pages.dev",
    credentials: true,
  });
  return corsMiddlewareHandler(c, next);
});

app.route("/api/v1", router);
app.route("/api/v2/pdaotao", pdaotaoV2);

export default app;
