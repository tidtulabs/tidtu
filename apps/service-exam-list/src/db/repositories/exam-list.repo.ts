import { eq, sql } from "drizzle-orm";
import { examCatalog, examFiles, examList, examListMeta, examListStatus } from "db-tidtu-v2/schema";
import type { ExamListItem } from "types";
import { getDb } from "@db/client";
import { withDbRetry } from "../retry";

function toEpochMs(value?: string | null): number | null {
  if (!value) return null;
  const raw = String(value).trim();
  const m = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (m) {
    const [, dd, mm, yyyy, hh = "0", mi = "0", ss = "0"] = m;
    const dt = new Date(
      Number(yyyy),
      Number(mm) - 1,
      Number(dd),
      Number(hh),
      Number(mi),
      Number(ss),
    );
    const ts = dt.getTime();
    return Number.isNaN(ts) ? null : ts;
  }
  const ts = Date.parse(raw);
  return Number.isNaN(ts) ? null : ts;
}

export async function updateExamListStatus(
  status: "idle" | "updating" | "ready" | "failed",
  error?: string | null,
): Promise<void> {
  const db = await getDb();
  const now = Date.now();
  const existing = await withDbRetry(() =>
    db
      .select({
        startedAt: examListStatus.startedAt,
        lastSuccessAt: examListStatus.lastSuccessAt,
        failedAt: examListStatus.failedAt,
      })
      .from(examListStatus)
      .where(eq(examListStatus.id, 1))
      .get(),
  );

  const startedAt = status === "updating" ? now : (existing?.startedAt ?? null);
  const lastSuccessAt = status === "ready" ? now : (existing?.lastSuccessAt ?? null);
  const failedAt = status === "failed" ? now : (existing?.failedAt ?? null);

  await withDbRetry(() =>
    db
      .insert(examListStatus)
      .values({
        id: 1,
        status,
        startedAt,
        lastSuccessAt,
        failedAt,
        error: error ?? null,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: examListStatus.id,
        set: {
          status,
          startedAt,
          lastSuccessAt,
          failedAt,
          error: error ?? null,
          updatedAt: now,
        },
      })
      .run(),
  );
}

export async function getExamListStatus(): Promise<{
  status: string;
  started_at?: number | null;
  error?: string | null;
} | null> {
  const db = await getDb();
  const row = await withDbRetry(() =>
    db
      .select({
        status: examListStatus.status,
        started_at: examListStatus.startedAt,
        last_success_at: examListStatus.lastSuccessAt,
        failed_at: examListStatus.failedAt,
        error: examListStatus.error,
        updated_at: examListStatus.updatedAt,
      })
      .from(examListStatus)
      .where(eq(examListStatus.id, 1))
      .get(),
  );

  return row || null;
}

export async function replaceExamListSnapshot(params: {
  items: ExamListItem[];
  meta: { nextPagination?: string | null; currentPagination?: string | null; dateCreated?: string };
}): Promise<void> {
  const db = await getDb();
  const now = Date.now();
  const { meta } = params;
  const deduped = new Map<string, ExamListItem>();
  for (const item of params.items) {
    if (!item.examId) continue;
    deduped.set(item.examId, item);
  }
  const items = [...deduped.values()];
  const catalogChunkSize = 10;

  for (let i = 0; i < items.length; i += catalogChunkSize) {
    const chunk = items.slice(i, i + catalogChunkSize);
    await withDbRetry(() =>
      db
        .insert(examCatalog)
        .values(
          chunk.map((item) => ({
            examId: item.examId,
            examTitle: item.examTitle,
            examDetailsUrl: item.examDetailsUrl,
            uploadDateTs: toEpochMs(item.uploadDate),
            uploadDateRaw: item.uploadDate || null,
            isNew: item.isNew ? 1 : 0,
            pagination: item.pagination ?? null,
            rowNum: item.row ?? null,
            updatedAt: now,
          })),
        )
        .onConflictDoUpdate({
          target: examCatalog.examId,
          set: {
            examTitle: sql`excluded.exam_title`,
            examDetailsUrl: sql`excluded.exam_details_url`,
            uploadDateTs: sql`excluded.upload_date_ts`,
            uploadDateRaw: sql`excluded.upload_date_raw`,
            isNew: sql`excluded.is_new`,
            pagination: sql`excluded.pagination`,
            rowNum: sql`excluded.row_num`,
            updatedAt: sql`excluded.updated_at`,
          },
        })
        .run(),
    );
  }

  // D1 sqlite-proxy local does not support SQL BEGIN/COMMIT transactions.
  // Keep snapshot consistent by upserting positions and trimming the tail.
  await withDbRetry(() =>
    db
      .delete(examList)
      .where(sql`${examList.position} > ${items.length}`)
      .run(),
  );

  const listChunkSize = 50;
  for (let i = 0; i < items.length; i += listChunkSize) {
    const chunk = items.slice(i, i + listChunkSize);
    await withDbRetry(() =>
      db
        .insert(examList)
        .values(
          chunk.map((item, index) => ({
            position: i + index + 1,
            examId: item.examId,
          })),
        )
        .onConflictDoUpdate({
          target: examList.position,
          set: {
            examId: sql`excluded.exam_id`,
          },
        })
        .run(),
    );
  }

  await withDbRetry(() =>
    db
      .insert(examListMeta)
      .values({
        id: 1,
        totalCount: items.length,
        nextPagination: meta.nextPagination ?? null,
        currentPagination: meta.currentPagination ?? null,
        dateCreated: meta.dateCreated ?? new Date().toISOString(),
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: examListMeta.id,
        set: {
          totalCount: items.length,
          nextPagination: meta.nextPagination ?? null,
          currentPagination: meta.currentPagination ?? null,
          dateCreated: meta.dateCreated ?? new Date().toISOString(),
          updatedAt: now,
        },
      })
      .run(),
  );
}

export async function pruneExamCatalogNotInList(): Promise<void> {
  const db = await getDb();
  await withDbRetry(() =>
    db
      .delete(examCatalog)
      .where(
        sql`${examCatalog.examId} not in (select ${examList.examId} from ${examList})
					and ${examCatalog.examId} not in (select ${examFiles.examId} from ${examFiles})`,
      )
      .run(),
  );
}
