import { asc, eq, sql } from "drizzle-orm";
import { examCatalog, examList } from "db-tidtu-v2/schema";
import { ScrapedExam } from "types";
import { getDb } from "@db/client";
import { withDbRetry } from "../retry";
import { toEpochMs } from "./shared";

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
        examDetailsUrl: exam.fileUrl,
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
          examDetailsUrl: exam.fileUrl,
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
