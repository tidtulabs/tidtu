import { asc, eq, inArray, sql } from "drizzle-orm";
import { examCatalog, examFiles, examList } from "db-tidtu-v2/schema";
import { ScrapedExam } from "types";
import { getDb } from "@db/client";
import { withDbRetry } from "../retry";
import { toAbsoluteExamUrl, toEpochMs } from "../utils";

export async function getExamListSnapshotForScan(): Promise<ScrapedExam[]> {
  const db = await getDb();
  const rows = await withDbRetry(() =>
    db
      .select({
        examId: examCatalog.examId,
        examTitle: examCatalog.examTitle,
        examDetailsUrl: examCatalog.examDetailsUrl,
        uploadDate: examCatalog.uploadDateRaw,
        pagination: examCatalog.pagination,
        row: examCatalog.rowNum,
      })
      .from(examList)
      .innerJoin(examCatalog, eq(examCatalog.examId, examList.examId))
      .orderBy(asc(examList.position))
      .all(),
  );

  return rows.map((row) => {
    const safeFileName = (row.examTitle || "").replace(/[/\\?%*:|"<>]/g, "-").replace(/\s+/g, "_");
    return {
      examId: row.examId,
      examTitle: row.examTitle || "",
      fileUrl: row.examDetailsUrl || "",
      fileName: safeFileName,
      uploadDate: row.uploadDate || "",
      pagination: row.pagination || 1,
      row: row.row || 1,
    };
  });
}

export async function getExamListCount(): Promise<number> {
  const db = await getDb();
  const row = await withDbRetry(() =>
    db
      .select({ total: sql<number>`count(*)` })
      .from(examList)
      .get(),
  );
  return Number(row?.total || 0);
}

export async function upsertExamCatalog(exam: ScrapedExam): Promise<void> {
  const db = await getDb();
  const now = Date.now();
  await withDbRetry(() =>
    db
      .insert(examCatalog)
      .values({
        examId: exam.examId,
        examTitle: exam.examTitle,
        examDetailsUrl: toAbsoluteExamUrl(exam.fileUrl),
        uploadDateTs: toEpochMs(exam.uploadDate),
        uploadDateRaw: exam.uploadDate || null,
        isNew: 0,
        pagination: exam.pagination || null,
        rowNum: exam.row || null,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: examCatalog.examId,
        set: {
          examTitle: exam.examTitle,
          examDetailsUrl: toAbsoluteExamUrl(exam.fileUrl),
          uploadDateTs: toEpochMs(exam.uploadDate),
          uploadDateRaw: exam.uploadDate || null,
          pagination: exam.pagination || null,
          rowNum: exam.row || null,
          updatedAt: now,
        },
      })
      .run(),
  );
}

export async function deleteOrphanExamCatalog(): Promise<string[]> {
  const db = await getDb();
  const orphans = await withDbRetry(() =>
    db
      .select({ examId: examCatalog.examId })
      .from(examCatalog)
      .where(
        sql`NOT EXISTS (SELECT 1 FROM exam_list WHERE exam_list.exam_id = ${examCatalog.examId})
            AND NOT EXISTS (SELECT 1 FROM exam_files WHERE exam_files.exam_id = ${examCatalog.examId})`,
      )
      .all(),
  );

  const ids = orphans.map((row) => row.examId);
  if (ids.length === 0) return [];

  await withDbRetry(() =>
    db
      .delete(examCatalog)
      .where(
        sql`${inArray(examCatalog.examId, ids)}
            AND NOT EXISTS (SELECT 1 FROM exam_list WHERE exam_list.exam_id = ${examCatalog.examId})
            AND NOT EXISTS (SELECT 1 FROM exam_files WHERE exam_files.exam_id = ${examCatalog.examId})`,
      )
      .run(),
  );

  return ids;
}
