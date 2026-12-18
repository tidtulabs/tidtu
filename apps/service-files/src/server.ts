import "dotenv/config";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { bearerAuth } from "hono/bearer-auth";
import { requestId } from "hono/request-id";
import { structuredLogger } from "@hono/structured-logger";
import { sql } from "drizzle-orm";
import { getDb } from "@db/client";
import { finalizePendingExamFiles } from "@services/exam-files.service";
import { autoResumeExamFilesScan } from "@controllers/exam-files.controller";
import examFilesRouter from "@routes/exam-files";
import { logger } from "@lib/logger";

const app = new Hono();
const isDev = (process.env.NODE_ENV || "production") === "dev";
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
  const token = process.env.EXAM_FILES_INTERNAL_API_TOKEN;
  if (!token) return next();
  return bearerAuth({ token })(c, next);
});

app.get("/health", (c) => {
  return c.json({
    status: "ok",
    service: "service-files",
    timestamp: new Date().toISOString(),
  });
});

app.route("/api/v2", examFilesRouter);

const port = Number(process.env.PORT) || 4012;
const nodeEnv = process.env.NODE_ENV || "production";

async function bootstrap() {
  try {
    const db = await getDb();
    await db.run(sql`SELECT 1`);
  } catch (error: any) {
    logger.error({ err: error }, "d1.connection_check_failed");
  }

  if (nodeEnv === "dev") {
    logger.info({ bucket: "tidtu-files" }, "storage.mode.local_r2");
  } else {
    logger.info("storage.mode.remote_r2");
  }

  serve({
    fetch: app.fetch,
    port,
  });

  logger.info({ port, env: nodeEnv }, "service-files.listening");

  // Resume unfinished exam-file finalization, then auto-resume sync if needed.
  void finalizePendingExamFiles();
  void autoResumeExamFilesScan().catch((error: any) => {
    logger.error(
      { err: error, cause: (error as any)?.cause?.message || String((error as any)?.cause || "") },
      "exam-files.auto_resume.failed",
    );
  });
}

void bootstrap();
