import { eq } from "drizzle-orm";
import { examFilesStatus, examListStatus } from "db-tidtu-v2/schema";
import { getDb } from "@db/client";
import { withDbRetry } from "../retry";

export type SyncStatus = "idle" | "updating" | "ready" | "failed" | "waiting_list" | "interrupted";

export async function updateExamFilesStatus(
  status: SyncStatus,
  options?: { errorMessage?: string | null; phase?: string | null },
): Promise<void> {
  const db = await getDb();
  const now = Date.now();
  const existing = await withDbRetry(() =>
    db
      .select({
        startedAt: examFilesStatus.startedAt,
        lastSuccessAt: examFilesStatus.lastSuccessAt,
        failedAt: examFilesStatus.failedAt,
        error: examFilesStatus.error,
      })
      .from(examFilesStatus)
      .where(eq(examFilesStatus.id, 1))
      .get(),
  );

  const startedAt =
    status === "updating" || status === "waiting_list"
      ? (existing?.startedAt ?? now)
      : (existing?.startedAt ?? null);
  const lastSuccessAt = status === "ready" ? now : (existing?.lastSuccessAt ?? null);
  const failedAt = status === "failed" ? now : (existing?.failedAt ?? null);
  const error = options?.errorMessage ?? (status === "ready" ? null : (existing?.error ?? null));
  const phase = options?.phase ?? null;

  await withDbRetry(() =>
    db
      .insert(examFilesStatus)
      .values({ id: 1, status, phase, startedAt, lastSuccessAt, failedAt, error, updatedAt: now })
      .onConflictDoUpdate({
        target: examFilesStatus.id,
        set: { status, phase, startedAt, lastSuccessAt, failedAt, error, updatedAt: now },
      })
      .run(),
  );
}

export async function getExamFilesStatus(): Promise<any | null> {
  const db = await getDb();
  const row = await withDbRetry(() =>
    db
      .select({
        status: examFilesStatus.status,
        phase: examFilesStatus.phase,
        startedAt: examFilesStatus.startedAt,
        lastSuccessAt: examFilesStatus.lastSuccessAt,
        failedAt: examFilesStatus.failedAt,
        error: examFilesStatus.error,
        updatedAt: examFilesStatus.updatedAt,
      })
      .from(examFilesStatus)
      .where(eq(examFilesStatus.id, 1))
      .get(),
  );
  if (!row) return null;
  return {
    status: row.status,
    phase: row.phase,
    started_at: row.startedAt,
    last_success_at: row.lastSuccessAt,
    failed_at: row.failedAt,
    error: row.error,
    updated_at: row.updatedAt,
  };
}

export async function getExamListStatus(): Promise<any | null> {
  const db = await getDb();
  const row = await withDbRetry(() =>
    db
      .select({
        status: examListStatus.status,
        startedAt: examListStatus.startedAt,
        lastSuccessAt: examListStatus.lastSuccessAt,
        failedAt: examListStatus.failedAt,
        error: examListStatus.error,
        updatedAt: examListStatus.updatedAt,
      })
      .from(examListStatus)
      .where(eq(examListStatus.id, 1))
      .get(),
  );
  if (!row) return null;
  return {
    status: row.status,
    started_at: row.startedAt,
    last_success_at: row.lastSuccessAt,
    failed_at: row.failedAt,
    error: row.error,
    updated_at: row.updatedAt,
  };
}

// Backward-compatible alias used by existing scan code
export async function updateScanStatus(
  status: "updating" | "ready" | "failed",
  errorMessage?: string,
): Promise<void> {
  await updateExamFilesStatus(status, {
    errorMessage: errorMessage ?? null,
    phase: status === "updating" ? "scanning" : null,
  });
}
