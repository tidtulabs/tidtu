import "dotenv/config";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { bearerAuth } from "hono/bearer-auth";
import { sql } from "drizzle-orm";
import { getDb } from "@db/client";
import { resumePendingExtractions } from "@services/exam-files.service";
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

if (isDev) {
  app.use("*", async (c, next) => {
    const startedAt = Date.now();
    await next();
    logger.debug(`${c.req.method} ${c.req.path} ${c.res.status} ${Date.now() - startedAt}ms`);
  });
}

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
    logger.error("D1 connection check failed", { error: error?.message || String(error) });
  }

  if (nodeEnv === "dev") {
    logger.info("Storage mode: local R2 (Miniflare)", { bucket: "tidtu-files" });
  } else {
    logger.info("Storage mode: remote R2");
  }

  serve({
    fetch: app.fetch,
    port,
  });

  logger.info(`service-files listening on http://localhost:${port}`, { env: nodeEnv });

  // Resume unfinished exam-file finalization, then auto-resume scan if needed.
  void resumePendingExtractions();
  void autoResumeExamFilesScan().catch((error: any) => {
    logger.error("Exam-files auto-resume failed", {
      error: error?.message || String(error),
      cause: (error as any)?.cause?.message || String((error as any)?.cause || ""),
    });
  });
}

void bootstrap();
