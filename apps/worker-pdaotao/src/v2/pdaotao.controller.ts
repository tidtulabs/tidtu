import { Context } from "hono";
import { eq } from "drizzle-orm";
import { examFiles, pdaotaoServerStatus } from "db-tidtu-v2/schema";
import { BASE_URL } from "utils/base-url";
import * as response from "utils/response";
import * as services from "v2/pdaotao.service";
import { getDbV2 } from "v2/db";
import { resolveExamDownloadLink } from "services/pdaotao";

function getContentType(ext: string): string {
  const map: Record<string, string> = {
    pdf: "application/pdf",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    xls: "application/vnd.ms-excel",
  };
  return map[ext] || "application/octet-stream";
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
    const result = await services.getExamStatusResponse(c);
    return response.success(c, result);
  } catch (err: any) {
    return response.serverError(c, err.message);
  }
};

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

  const ttlMs = isUp ? 300000 : 120000;
  await db
    .insert(pdaotaoServerStatus)
    .values({ id: 1, isUp: isUp ? 1 : 0, expiresAt: now + ttlMs, updatedAt: now })
    .onConflictDoUpdate({
      target: pdaotaoServerStatus.id,
      set: { isUp: isUp ? 1 : 0, expiresAt: now + ttlMs, updatedAt: now },
    })
    .run();

  return isUp;
}

async function markPdaotaoServerDown(c: Context): Promise<void> {
  const db = getDbV2(c);
  const now = Date.now();
  await db
    .insert(pdaotaoServerStatus)
    .values({ id: 1, isUp: 0, expiresAt: now + 120000, updatedAt: now })
    .onConflictDoUpdate({
      target: pdaotaoServerStatus.id,
      set: { isUp: 0, expiresAt: now + 120000, updatedAt: now },
    })
    .run();
}

export const fetchExamDownloadLink = async (c: Context) => {
  const examId = c.req.param("examId");

  if (!examId || !/^\d+$/.test(examId)) {
    return response.badRequest(c, "Invalid exam id");
  }

  let isSchoolUp = true;
  try {
    isSchoolUp = await getPdaotaoServerUp(c);
  } catch {
    isSchoolUp = true;
  }

  if (isSchoolUp) {
    try {
      const url = await withTimeout(resolveExamDownloadLink(c), 10000);
      if (url) {
        return response.success(c, {
          url: `${BASE_URL}/${url}`,
          fallback: false,
        });
      }
    } catch (err: any) {
      console.warn(`[v2][fetchExamDownloadLink] resolve failed for exam ${examId}: ${err.message}`);
      try {
        await markPdaotaoServerDown(c);
      } catch {}
    }
  }

  let fileName = "";
  let fileType = "";
  let r2Key = "";
  try {
    const db = getDbV2(c);
    const row = await db
      .select({
        fileName: examFiles.fileName,
        fileType: examFiles.fileType,
        storageKey: examFiles.storageKey,
      })
      .from(examFiles)
      .where(eq(examFiles.examId, examId))
      .get();
    if (row) {
      fileName = row.fileName || "";
      fileType = row.fileType || "";
      r2Key = row.storageKey || "";
    }
  } catch (dbErr: any) {
    console.warn(`[v2][fetchExamDownloadLink] Could not query TIDTU_DB_V2: ${dbErr.message}`);
  }

  const r2 = (c.env as any).TIDTU_FILES;
  if (r2 && r2Key) {
    try {
      const object = await r2.get(r2Key);
      if (object) {
        const ext = fileType || "pdf";
        const baseName = fileName ? fileName.replace(/\.[^/.]+$/, "") : examId;
        const downloadFileName = `${baseName}.${ext}`;
        const encodedFileName = encodeURIComponent(downloadFileName);
        const r2ContentType = object.httpMetadata?.contentType || getContentType(ext);

        return c.body(object.body, 200, {
          "Content-Type": r2ContentType,
          "Content-Disposition": `attachment; filename="${encodedFileName}"; filename*=UTF-8''${encodedFileName}`,
          "Content-Length": String(object.size),
          "Cache-Control": "public, max-age=31536000",
        });
      }
    } catch (r2Err: any) {
      console.error(`[v2][fetchExamDownloadLink] R2 fallback failed: ${r2Err.message}`);
    }
  }

  return response.notFound(c, "Exam file not found");
};
