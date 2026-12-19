import { Context } from "hono";
import { eq } from "drizzle-orm";
import { examCatalog, examFiles, pdaotaoServerStatus } from "db-tidtu-v2/schema";
import { BASE_URL } from "utils/base-url";
import * as response from "utils/response";
import * as services from "v2/pdaotao.service";
import { getDbV2 } from "v2/db";
import { resolveExamDownloadLinkV2 } from "v2/exam-download.service";
import { createLogger } from "v2/logger";

function getContentType(fileType: string): string {
  const map: Record<string, string> = {
    pdf: "application/pdf",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    xls: "application/vnd.ms-excel",
  };
  return map[fileType] || "application/octet-stream";
}

const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T> => {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Timeout")), ms)),
  ]);
};

export const getExamList = async (c: Context) => {
  try {
    const result = await services.getExamListResponse(c);
    return response.success(c, result.data, result.meta);
  } catch (err: any) {
    return response.serverError(c, err.message);
  }
};

export const getExamListStatus = async (c: Context) => {
  try {
    const result = await services.getExamListStatusResponse(c);
    return response.success(c, result);
  } catch (err: any) {
    return response.serverError(c, err.message);
  }
};

export const invalidateExamListCache = async (c: Context) => {
  const expectedToken = (c.env as any).PDAOTAO_INTERNAL_API_TOKEN;
  if (!expectedToken) {
    return response.serverError(c, "PDAOTAO_INTERNAL_API_TOKEN is not configured");
  }

  const auth = c.req.header("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice("Bearer ".length) : "";
  if (!token || token !== expectedToken) {
    return c.json({ success: false, message: "Unauthorized", data: null }, 401);
  }

  try {
    const result = await services.invalidateExamListCache(c);
    if (!result.ok && (result as any).reason === "kv_not_configured") {
      return response.serverError(c, "TIDTU_KV_V2 is not configured");
    }
    if (!result.ok) {
      return c.json(
        { success: false, message: "Failed to invalidate one or more cache keys", data: result },
        500,
      );
    }
    return response.success(c, result);
  } catch (err: any) {
    return response.serverError(c, err.message);
  }
};

async function setPdaotaoServerStatus(c: Context, isUp: boolean, ttlMs: number): Promise<void> {
  const db = getDbV2(c);
  const now = Date.now();
  await db
    .insert(pdaotaoServerStatus)
    .values({ id: 1, isUp: isUp ? 1 : 0, expiresAt: now + ttlMs, updatedAt: now })
    .onConflictDoUpdate({
      target: pdaotaoServerStatus.id,
      set: { isUp: isUp ? 1 : 0, expiresAt: now + ttlMs, updatedAt: now },
    })
    .run();
}

async function getPdaotaoServerUp(c: Context): Promise<boolean> {
  const db = getDbV2(c);
  const now = Date.now();
  const row = await db
    .select({ isUp: pdaotaoServerStatus.isUp, expiresAt: pdaotaoServerStatus.expiresAt })
    .from(pdaotaoServerStatus)
    .where(eq(pdaotaoServerStatus.id, 1))
    .get();

  if (row && Number(row.expiresAt) > now) {
    return Number(row.isUp) === 1;
  }

  let isUp = false;
  try {
    const pingRes = await fetch(BASE_URL, {
      method: "HEAD",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      },
      signal: AbortSignal.timeout(5000),
    });
    isUp = pingRes.ok;
  } catch {
    isUp = false;
  }

  await setPdaotaoServerStatus(c, isUp, isUp ? 300000 : 120000);
  return isUp;
}

async function markPdaotaoServerDown(c: Context): Promise<void> {
  await setPdaotaoServerStatus(c, false, 120000);
}

function toDetailEndpoint(detailUrl: string, examId: string): string {
  if (detailUrl) {
    try {
      const parsed = new URL(detailUrl);
      const path = parsed.pathname.replace(/^\/+/, "");
      return `${path}${parsed.search}` || `EXAM_LIST_Detail/?ID=${examId}&lang=VN`;
    } catch {
      return detailUrl.replace(/^https?:\/\/[^/]+\/?/, "");
    }
  }
  return `EXAM_LIST_Detail/?ID=${examId}&lang=VN`;
}

function buildDownloadFileName(input: {
  examTitle: string;
  fileName: string;
  examId: string;
  fileType: string;
}): string {
  const ext = input.fileType || "pdf";
  const rawBaseName =
    input.examTitle ||
    (input.fileName ? input.fileName.replace(/\.[^/.]+$/, "") : "") ||
    input.examId;
  const safeBaseName = rawBaseName
    .replace(/[/\\?%*:|"<>]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  return `${safeBaseName || input.examId}.${ext}`;
}

export const downloadExamFile = async (c: Context) => {
  const log = createLogger(c.env as { LOG_LEVEL?: string });
  const examId = c.req.param("examId");
  if (!examId || !/^\d+$/.test(examId)) {
    return response.badRequest(c, "Invalid exam id");
  }

  let fileName = "";
  let fileType = "";
  let storageKey = "";
  let examTitle = "";
  let detailUrl = "";
  let fileStatus = "";
  try {
    const db = getDbV2(c);
    const row = await db
      .select({
        fileName: examFiles.fileName,
        fileType: examFiles.fileType,
        storageKey: examFiles.storageKey,
        fileStatus: examFiles.status,
        examDetailsUrl: examCatalog.examDetailsUrl,
        examTitle: examCatalog.examTitle,
      })
      .from(examCatalog)
      .leftJoin(examFiles, eq(examFiles.examId, examCatalog.examId))
      .where(eq(examCatalog.examId, examId))
      .get();

    if (row) {
      fileName = row.fileName || "";
      fileType = row.fileType || "";
      storageKey = row.storageKey || "";
      fileStatus = row.fileStatus || "";
      detailUrl = row.examDetailsUrl || "";
      examTitle = row.examTitle || "";
    }
  } catch (error: any) {
    log.warn("v2.exam-download.db.read_failed", {
      examId,
      error: error?.message || String(error),
    });
  }

  let isSchoolUp = true;
  try {
    isSchoolUp = await getPdaotaoServerUp(c);
  } catch {
    isSchoolUp = true;
  }

  log.info("v2.exam-download.start", {
    examId,
    hasDetailUrl: Boolean(detailUrl),
    hasStorageKey: Boolean(storageKey),
    fileStatus: fileStatus || null,
    isSchoolUp,
  });

  if (isSchoolUp) {
    const detailEndpoint = toDetailEndpoint(detailUrl, examId);
    try {
      const sourceUrl = await withTimeout(
        resolveExamDownloadLinkV2(c, examId, detailEndpoint),
        10000,
      );
      if (sourceUrl) {
        log.info("v2.exam-download.source.resolved", { examId, detailEndpoint, sourceUrl });
        return response.success(c, { url: sourceUrl, fallback: false });
      }

      log.warn("v2.exam-download.source.empty", { examId, detailEndpoint });
    } catch (error: any) {
      log.warn("v2.exam-download.source.failed", {
        examId,
        detailEndpoint,
        error: error?.message || String(error),
      });
      try {
        await markPdaotaoServerDown(c);
      } catch {}
    }
  } else {
    log.warn("v2.exam-download.source.skipped_school_down", { examId });
  }

  const r2Bucket = (c.env as any).TIDTU_FILES_V2;
  const canUseR2Fallback =
    Boolean(storageKey) && (fileStatus === "done" || fileStatus === "downloaded");

  if (r2Bucket && canUseR2Fallback) {
    try {
      const r2Object = await r2Bucket.get(storageKey);
      if (r2Object) {
        log.info("v2.exam-download.r2.fallback", { examId, storageKey, fileStatus });
        const resolvedFileType = fileType || "pdf";
        const downloadFileName = buildDownloadFileName({
          examTitle,
          fileName,
          examId,
          fileType: resolvedFileType,
        });
        const encodedFileName = encodeURIComponent(downloadFileName);
        const contentType = r2Object.httpMetadata?.contentType || getContentType(resolvedFileType);

        return c.body(r2Object.body, 200, {
          "Content-Type": contentType,
          "Content-Disposition": `attachment; filename="${encodedFileName}"; filename*=UTF-8''${encodedFileName}`,
          "Content-Length": String(r2Object.size),
          "Cache-Control": "public, max-age=31536000",
        });
      }
    } catch (error: any) {
      log.error("v2.exam-download.r2.failed", {
        examId,
        storageKey,
        error: error?.message || String(error),
      });
    }
  }

  log.warn("v2.exam-download.not_found", {
    examId,
    hasDetailUrl: Boolean(detailUrl),
    hasStorageKey: Boolean(storageKey),
    fileStatus: fileStatus || null,
  });
  return response.notFound(c, "Exam file not found");
};
