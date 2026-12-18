import "dotenv/config";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { bearerAuth } from "hono/bearer-auth";
import { requestId } from "hono/request-id";
import { structuredLogger } from "@hono/structured-logger";
import { sql } from "drizzle-orm";
import examListRouter from "@routes/exam-list";
import { getDb } from "@db/index";
import { logger } from "@lib/logger";

const app = new Hono();
const port = Number(process.env.PORT) || 4011;
const nodeEnv = process.env.NODE_ENV || "production";
const isDev = nodeEnv === "dev";
const corsOrigin = process.env.CORS_ORIGIN;

if (isDev) {
  app.use("*", cors({ origin: "*" }));
} else if (corsOrigin && corsOrigin !== "false") {
  app.use("*", cors({ origin: corsOrigin }));
}

app.use("*", requestId());
app.use(
  "*",
  structuredLogger({
    createLogger: (c) => logger.child({ requestId: c.var.requestId }),
    onResponse: (log, c, elapsedMs) =>
      log.info(
        { method: c.req.method, path: c.req.path, status: c.res.status, elapsedMs },
        "request completed",
      ),
  }),
);

// Auth middleware: protect all /api/* routes with Bearer token
app.use("/api/*", (c, next) => {
  const token = process.env.EXAM_LIST_INTERNAL_API_TOKEN;
  if (!token) return next();
  return bearerAuth({ token })(c, next);
});

app.get("/health", (c) => {
  return c.json({
    status: "ok",
    service: "service-exam-list",
    timestamp: new Date().toISOString(),
  });
});

app.route("/api/v2", examListRouter);

async function bootstrap() {
  try {
    const db = await getDb();
    await db.run(sql`SELECT 1`);
  } catch (error: any) {
    logger.error({ err: error }, "D1 connection check failed");
  }

  serve({
    fetch: app.fetch,
    port,
  });

  logger.info({ port, env: nodeEnv }, "service-exam-list listening");
}

void bootstrap();
