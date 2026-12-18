import { Context } from "hono";
import pLimit from "p-limit";
import { ScrapedExam } from "types";
import { processExamTask } from "@services/exam-files.service";
import {
  updateExamFilesStatus,
  getExamFilesStatus,
  getExamListStatus,
  getAllStoredExams,
  deleteExamRecord,
  deleteOrphanExamCatalog,
  getExistingExamsBatch,
  getSyncedExamFilesCount,
  getExamListCount,
  getExamListSnapshotForScan,
  updateFileStatus,
} from "@db/index";
import { deleteFromR2Node } from "@storage/r2";
import { logger } from "@lib/logger";

let activeScanAbortController: AbortController | null = null;

const FILES_TTL_MS = 10 * 60 * 1000;
const LIST_TTL_MS = 5 * 60 * 1000;
const WAIT_POLL_MS = 15 * 1000;
const WAIT_TIMEOUT_MS = 15 * 60 * 1000;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    const base = err.message || err.name || "Unknown error";
    const cause = (err as any).cause;
    if (cause instanceof Error && cause.message) {
      return `${base} | cause: ${cause.message}`;
    }
    if (typeof cause === "string" && cause.trim()) {
      return `${base} | cause: ${cause}`;
    }
    return base;
  }
  if (typeof err === "string") return err;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

function isListUpdating(status: any): boolean {
  return status?.status === "updating" && Date.now() - Number(status.started_at || 0) < LIST_TTL_MS;
}

function isFilesBusy(status: any): boolean {
  return (
    (status?.status === "updating" || status?.status === "waiting_list") &&
    Date.now() - Number(status.started_at || 0) < FILES_TTL_MS
  );
}

async function waitForExamListReady(signal: AbortSignal): Promise<"ready" | "timeout" | "aborted"> {
  const start = Date.now();
  while (!signal.aborted) {
    const listStatus = await getExamListStatus();
    if (!isListUpdating(listStatus)) return "ready";
    if (Date.now() - start > WAIT_TIMEOUT_MS) return "timeout";
    await sleep(WAIT_POLL_MS);
  }
  return "aborted";
}

async function runScanPass(
  isDeepScan: boolean,
  signal: AbortSignal,
): Promise<"completed" | "interrupted" | "failed"> {
  const log = logger.child({ component: "exam-files-scan", deep: isDeepScan });
  try {
    const listStatusAtStart = await getExamListStatus();
    log.debug(
      {
        examListStatus: listStatusAtStart?.status || null,
        examListStartedAt: listStatusAtStart?.started_at || null,
        examListUpdatedAt: (listStatusAtStart as any)?.updated_at || null,
      },
      "scan.pass.start",
    );

    await updateExamFilesStatus("updating", { phase: "scanning" });

    const examList = await getExamListSnapshotForScan();
    if (examList.length === 0) {
      const listStatus = await getExamListStatus();
      if (isListUpdating(listStatus)) {
        log.info(
          "Exam list is empty while exam-list sync is running; waiting for exam-list to finish",
        );
        return "interrupted";
      }
      log.info("Exam list is empty in DB; skipping exam-files scan");
      await updateExamFilesStatus("ready", { phase: null, errorMessage: null });
      return "completed";
    }

    const debugExamIds = new Set(["65789", "65790"]);
    const debugPositions = examList
      .map((exam, index) => ({ index, examId: exam.examId, uploadDate: exam.uploadDate }))
      .filter((item) => debugExamIds.has(item.examId));
    const listCount = await getExamListCount();
    const syncedCount = await getSyncedExamFilesCount();
    const hasBacklog = listCount > 0 && syncedCount < listCount;
    const allowEarlyStop = !isDeepScan && !hasBacklog;

    log.info(
      {
        count: examList.length,
        deep: isDeepScan,
        listCount,
        syncedCount,
        hasBacklog,
        allowEarlyStop,
      },
      "Loaded exam list snapshot for scan",
    );
    log.debug(
      {
        total: examList.length,
        listCount,
        syncedCount,
        hasBacklog,
        allowEarlyStop,
        first: examList
          .slice(0, 5)
          .map((exam, index) => ({ index, examId: exam.examId, uploadDate: exam.uploadDate })),
        last: examList.slice(-5).map((exam, index) => ({
          index: examList.length - 5 + index,
          examId: exam.examId,
          uploadDate: exam.uploadDate,
        })),
        watched: debugPositions,
      },
      "Exam list snapshot debug",
    );

    const pendingExams: ScrapedExam[] = [];
    const activeExamIds = new Set<string>();
    for (const exam of examList) activeExamIds.add(exam.examId);

    let reachedEnd = isDeepScan;
    const batchSize = 50;

    if (isDeepScan) {
      for (let i = 0; i < examList.length; i += batchSize) {
        if (signal.aborted) return "interrupted";
        const listStatus = await getExamListStatus();
        if (isListUpdating(listStatus)) return "interrupted";

        const examBatch = examList.slice(i, i + batchSize);
        const examIds = examBatch.map((exam) => exam.examId);
        const existingExamMap = await getExistingExamsBatch(examIds);
        for (const exam of examBatch) {
          const existingUploadDate = existingExamMap.get(exam.examId);
          const isNewOrUpdated =
            existingUploadDate === undefined || exam.uploadDate !== existingUploadDate;
          if (debugExamIds.has(exam.examId) || isNewOrUpdated) {
            log.debug(
              {
                examId: exam.examId,
                uploadDate: exam.uploadDate,
                existingUploadDate: existingUploadDate ?? null,
                isNewOrUpdated,
              },
              "Deep scan exam check",
            );
          }
          if (isNewOrUpdated) pendingExams.push(exam);
        }
      }
      reachedEnd = true;
    } else {
      let foundExistingExam = false;
      for (let i = 0; i < examList.length; i += batchSize) {
        if (foundExistingExam) break;
        if (signal.aborted) return "interrupted";
        const listStatus = await getExamListStatus();
        if (isListUpdating(listStatus)) return "interrupted";

        const examBatch = examList.slice(i, i + batchSize);
        const examIds = examBatch.map((exam) => exam.examId);
        const existingExamMap = await getExistingExamsBatch(examIds);

        for (let j = 0; j < examBatch.length; j++) {
          const exam = examBatch[j];
          const index = i + j;
          const existingUploadDate = existingExamMap.get(exam.examId);
          const isNewOrUpdated =
            existingUploadDate === undefined || exam.uploadDate !== existingUploadDate;

          if (debugExamIds.has(exam.examId) || isNewOrUpdated) {
            log.debug(
              {
                index,
                examId: exam.examId,
                uploadDate: exam.uploadDate,
                existingUploadDate: existingUploadDate ?? null,
                isNewOrUpdated,
                hasBacklog,
              },
              "Quick scan exam check",
            );
          }

          if (isNewOrUpdated) {
            pendingExams.push(exam);
          } else if (allowEarlyStop) {
            log.debug(
              { index, examId: exam.examId, uploadDate: exam.uploadDate, existingUploadDate },
              "Found already indexed exam; stopping quick scan early",
            );
            foundExistingExam = true;
            break;
          }
        }
      }
      reachedEnd = !foundExistingExam;
    }

    if (pendingExams.length === 0) {
      log.info({ deep: isDeepScan, reachedEnd }, "No new or updated exams to process");
      if (!reachedEnd) {
        await updateExamFilesStatus("ready", { phase: null });
        return "completed";
      }
    } else {
      log.info({ pendingCount: pendingExams.length, deep: isDeepScan }, "Found exams to process");
    }

    let processedCount = 0;
    const concurrency = Number(process.env.SCAN_CONCURRENCY) || 1;
    const limit = pLimit(concurrency);

    const tasks = pendingExams.map((exam) =>
      limit(async () => {
        if (signal.aborted) return;
        const listStatus = await getExamListStatus();
        if (isListUpdating(listStatus)) return;
        try {
          await processExamTask(exam);
          processedCount++;
          if (global.gc) global.gc();
        } catch (err: any) {
          const message = toErrorMessage(err);
          try {
            await updateFileStatus(exam.examId, "failed", message);
          } catch (statusErr) {
            log.error(
              { err: statusErr, examId: exam.examId },
              "Failed to persist exam-file error status",
            );
          }
          log.error(
            { err, examId: exam.examId, fileName: exam.fileName, errorMessage: message },
            "Failed to process exam",
          );
        }
      }),
    );

    await Promise.all(tasks);

    if (signal.aborted) return "interrupted";
    const listStatusAfter = await getExamListStatus();
    if (isListUpdating(listStatusAfter)) return "interrupted";

    if (reachedEnd) {
      try {
        log.info("Scan reached end of exam list; checking for removed exams");
        const storedExams = await getAllStoredExams();
        const removedExams = storedExams.filter(
          (storedExam) => !activeExamIds.has(storedExam.exam_id),
        );
        if (removedExams.length > 0) {
          log.info(
            { count: removedExams.length },
            "Found removed exams; cleaning up local records",
          );
          for (const storedExam of removedExams) {
            const listStatus = await getExamListStatus();
            if (isListUpdating(listStatus) || signal.aborted) return "interrupted";

            if (storedExam.storage_key) {
              try {
                await deleteFromR2Node(storedExam.storage_key);
                log.info(
                  { examId: storedExam.exam_id, storageKey: storedExam.storage_key },
                  "Deleted orphaned R2 file",
                );
              } catch (error: any) {
                log.error(
                  { err: error, examId: storedExam.exam_id, storageKey: storedExam.storage_key },
                  "Failed to delete orphaned R2 file",
                );
              }
            }
            await deleteExamRecord(storedExam.id);
            log.info(
              { examId: storedExam.exam_id, fileName: storedExam.file_name },
              "Removed stale exam record",
            );
          }
        } else {
          log.info("No removed exams found; exam files are in sync");
        }

        const orphanCatalogIds = await deleteOrphanExamCatalog();
        if (orphanCatalogIds.length > 0) {
          log.info(
            { count: orphanCatalogIds.length, examIds: orphanCatalogIds },
            "Removed orphan exam_catalog rows",
          );
        } else {
          log.debug("No orphan exam_catalog rows found");
        }
      } catch (error: any) {
        log.error({ err: error }, "Cleanup check failed");
      }
    }

    await updateExamFilesStatus("ready", { phase: null, errorMessage: null });
    log.info(
      { processedCount, pendingCount: pendingExams.length, deep: isDeepScan, reachedEnd },
      "exam-files.sync.completed",
    );
    return "completed";
  } catch (err: any) {
    if (signal.aborted) return "interrupted";
    await updateExamFilesStatus("failed", {
      errorMessage: err?.message || "scan failed",
      phase: null,
    });
    log.error({ err }, "exam-files.sync.failed");
    return "failed";
  }
}

export async function startExamFilesScan(options?: {
  deep?: boolean;
  reason?: string;
  force?: boolean;
}) {
  const isDeepScan = options?.deep ?? false;
  const reason = options?.reason || "manual";
  const force = options?.force ?? false;

  const currentStatus = await getExamFilesStatus();
  if (!force && isFilesBusy(currentStatus)) {
    const waitingForList = currentStatus?.status === "waiting_list";
    return {
      accepted: false,
      status: currentStatus?.status,
      waitingForExamList: waitingForList,
      message: waitingForList
        ? "Exam files sync is already waiting for exam-list"
        : "Exam files sync is already in progress",
    };
  }

  const listStatus = await getExamListStatus();
  const waitingForList = isListUpdating(listStatus);

  if (activeScanAbortController) {
    activeScanAbortController.abort();
  }
  activeScanAbortController = new AbortController();
  const signal = activeScanAbortController.signal;

  await updateExamFilesStatus(waitingForList ? "waiting_list" : "updating", {
    phase: waitingForList ? "waiting_list" : "starting",
    errorMessage: null,
  });

  logger.info(
    {
      reason,
      deep: isDeepScan,
      waitingForList,
      examListStatus: listStatus?.status || null,
      examListStartedAt: listStatus?.started_at || null,
    },
    waitingForList ? "exam-files.sync.queued_waiting_exam_list" : "exam-files.sync.started",
  );

  (async () => {
    while (!signal.aborted) {
      const waitResult = await waitForExamListReady(signal);
      if (waitResult === "aborted") return;
      if (waitResult === "timeout") {
        await updateExamFilesStatus("failed", { errorMessage: "wait_list_timeout", phase: null });
        logger.error({ reason, deep: isDeepScan }, "Timed out waiting for exam-list to finish");
        return;
      }

      const latestListStatus = await getExamListStatus();
      if (isListUpdating(latestListStatus)) continue;

      const result = await runScanPass(isDeepScan, signal);
      if (result === "completed" || result === "failed") return;

      await updateExamFilesStatus("waiting_list", { phase: "waiting_list" });
      logger.info(
        { reason, deep: isDeepScan },
        "Exam-files scan interrupted by exam-list update; waiting to restart",
      );
    }
  })().catch(async (error: any) => {
    logger.error({ err: error, reason, deep: isDeepScan }, "exam-files.sync.background_failed");
    if (!signal.aborted) {
      await updateExamFilesStatus("failed", {
        errorMessage: error?.message || "critical scan error",
        phase: null,
      });
    }
  });

  return {
    accepted: true,
    status: waitingForList ? "waiting_list" : "updating",
    waitingForExamList: waitingForList,
    message: waitingForList
      ? "Exam files sync accepted (waiting for exam-list to finish)"
      : "Exam files sync accepted",
  };
}

export async function autoResumeExamFilesScan() {
  const status = await getExamFilesStatus();
  const listCount = await getExamListCount();
  const syncedCount = await getSyncedExamFilesCount();

  const wasInterrupted = status?.status === "updating" || status?.status === "waiting_list";
  const hasBacklog = listCount > 0 && syncedCount < listCount;

  if (!wasInterrupted && !hasBacklog) {
    logger.debug({ listCount, syncedCount }, "exam-files.sync.auto_resume.skipped");
    return;
  }

  if (listCount === 0) {
    logger.info("exam-files.sync.auto_resume.skipped_empty_list");
    return;
  }

  logger.info(
    {
      previousStatus: status?.status || null,
      listCount,
      syncedCount,
      reason: wasInterrupted ? "interrupted_status" : "backlog",
    },
    "exam-files.sync.auto_resume.triggered",
  );

  const result = await startExamFilesScan({
    deep: true,
    reason: "auto-resume",
    force: wasInterrupted,
  });
  if (!result.accepted) {
    logger.info(
      { message: result.message, status: result.status },
      "exam-files.sync.auto_resume.not_started",
    );
  }
}

export const syncExamFiles = async (c: Context) => {
  const isDeepScan = c.req.query("deep") === "true";
  logger.info({ deep: isDeepScan, reason: "http" }, "exam-files.sync.requested");
  const result = await startExamFilesScan({ deep: isDeepScan, reason: "http" });
  return c.json(
    {
      success: true,
      status: result.status,
      waitingForExamList: result.waitingForExamList,
      message: result.message,
    },
    result.accepted ? 202 : 200,
  );
};
