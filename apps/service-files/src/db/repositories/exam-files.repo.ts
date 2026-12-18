import { eq, inArray, sql } from "drizzle-orm";
import { examCatalog, examFiles } from "db-tidtu-v2/schema";
import { ScrapedExam, FileType, FileStatus } from "types";
import { getDb } from "@db/client";
import { withDbRetry } from "../retry";
import { upsertExamCatalog } from "./exam-catalog.repo";

export async function getFileHash(examId: string): Promise<string | null> {
  const db = await getDb();
  const row = await withDbRetry(() =>
    db
      .select({ fileHash: examFiles.fileHash })
      .from(examFiles)
      .where(eq(examFiles.examId, examId))
      .get(),
  );
  return row?.fileHash ?? null;
}

export async function getFileR2Key(examId: string): Promise<string | null> {
  const db = await getDb();
  const row = await withDbRetry(() =>
    db
      .select({ storageKey: examFiles.storageKey })
      .from(examFiles)
      .where(eq(examFiles.examId, examId))
      .get(),
  );
  return row?.storageKey ?? null;
}

export async function getFileId(examId: string): Promise<number | null> {
  const db = await getDb();
  const row = await withDbRetry(() =>
    db.select({ id: examFiles.id }).from(examFiles).where(eq(examFiles.examId, examId)).get(),
  );
  return row?.id ?? null;
}

function toAbsoluteExamUrl(fileUrl: string): string {
  const raw = (fileUrl || "").trim();
  if (!raw) return raw;
  if (/^https?:\/\//i.test(raw)) return raw;
  const baseUrl = (process.env.PDAOTAO_BASE_URL || "https://pdaotao.duytan.edu.vn").replace(
    /\/+$/,
    "",
  );
  const path = raw.replace(/^\/+/, "");
  return `${baseUrl}/${path}`;
}

export async function insertFile(
  exam: ScrapedExam,
  fileType: FileType,
  fileSize: number,
  storageKey: string,
  fileHash?: string,
): Promise<number> {
  const db = await getDb();
  const now = Date.now();
  const baseName = exam.fileName ? exam.fileName.replace(/\.[^/.]+$/, "") : exam.examId;
  const normalizedFileName = `${baseName}.${fileType}`;
  const fileUrl = toAbsoluteExamUrl(exam.fileUrl);

  await withDbRetry(() =>
    db
      .insert(examFiles)
      .values({
        examId: exam.examId,
        fileName: normalizedFileName,
        fileUrl,
        fileType,
        fileSize,
        fileHash: fileHash || null,
        storageKey,
        status: "downloaded",
        errorMessage: null,
        downloadedAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: examFiles.examId,
        set: {
          fileName: normalizedFileName,
          fileUrl,
          fileType,
          fileSize,
          fileHash: fileHash || null,
          storageKey,
          status: "downloaded",
          errorMessage: null,
          downloadedAt: now,
          updatedAt: now,
        },
      })
      .run(),
  );

  const row = await withDbRetry(() =>
    db.select({ id: examFiles.id }).from(examFiles).where(eq(examFiles.examId, exam.examId)).get(),
  );
  return row?.id || 0;
}

export async function upsertExamMetadata(exam: ScrapedExam): Promise<void> {
  await upsertExamCatalog(exam);
}

export async function updateFileStatus(
  examId: string,
  status: FileStatus,
  errorMessage?: string,
): Promise<void> {
  const db = await getDb();
  const now = Date.now();
  const nextStatus = status as any;
  if (errorMessage) {
    await withDbRetry(() =>
      db
        .update(examFiles)
        .set({ status: nextStatus, errorMessage, updatedAt: now })
        .where(eq(examFiles.examId, examId))
        .run(),
    );
    return;
  }
  await withDbRetry(() =>
    db
      .update(examFiles)
      .set({ status: nextStatus, updatedAt: now })
      .where(eq(examFiles.examId, examId))
      .run(),
  );
}

export async function getUploadedFiles(): Promise<
  { id: number; exam_id: string; storage_key: string; file_type: string; file_name: string }[]
> {
  const db = await getDb();
  const rows = await withDbRetry(() =>
    db
      .select({
        id: examFiles.id,
        exam_id: examFiles.examId,
        storage_key: examFiles.storageKey,
        file_type: examFiles.fileType,
        file_name: examFiles.fileName,
      })
      .from(examFiles)
      .where(eq(examFiles.status, "downloaded"))
      .all(),
  );

  return rows.map((row) => ({
    id: row.id,
    exam_id: row.exam_id,
    storage_key: row.storage_key || "",
    file_type: row.file_type,
    file_name: row.file_name || "",
  }));
}

export async function getAllStoredExams(): Promise<
  { id: number; exam_id: string; storage_key: string; file_name: string }[]
> {
  const db = await getDb();
  const rows = await withDbRetry(() =>
    db
      .select({
        id: examFiles.id,
        exam_id: examFiles.examId,
        storage_key: examFiles.storageKey,
        file_name: examFiles.fileName,
      })
      .from(examFiles)
      .all(),
  );

  return rows.map((row) => ({
    id: row.id,
    exam_id: row.exam_id,
    storage_key: row.storage_key || "",
    file_name: row.file_name || "",
  }));
}

export async function deleteExamRecord(id: number): Promise<void> {
  const db = await getDb();
  await withDbRetry(() => db.delete(examFiles).where(eq(examFiles.id, id)).run());
}

export async function getStoredExamsCount(): Promise<number> {
  const db = await getDb();
  const row = await withDbRetry(() =>
    db
      .select({ total: sql<number>`count(*)` })
      .from(examFiles)
      .get(),
  );
  return Number(row?.total || 0);
}

export async function getSyncedExamFilesCount(): Promise<number> {
  const db = await getDb();
  const row = await withDbRetry(() =>
    db
      .select({ total: sql<number>`count(*)` })
      .from(examFiles)
      .where(inArray(examFiles.status, ["downloaded", "done"] as any))
      .get(),
  );
  return Number(row?.total || 0);
}

export async function getExistingExamsBatch(
  examIds: string[],
): Promise<Map<string, string | null>> {
  const existing = new Map<string, string | null>();
  if (examIds.length === 0) return existing;

  const db = await getDb();
  const rows = await withDbRetry(() =>
    db
      .select({
        examId: examFiles.examId,
        uploadDateRaw: examCatalog.uploadDateRaw,
        fileHash: examFiles.fileHash,
      })
      .from(examFiles)
      .leftJoin(examCatalog, eq(examCatalog.examId, examFiles.examId))
      .where(inArray(examFiles.examId, examIds))
      .all(),
  );

  for (const row of rows) {
    if (row.fileHash) existing.set(row.examId, row.uploadDateRaw ?? null);
  }
  return existing;
}
