import { Context } from "hono";
import { scrapeExamList, type ExamListItem } from "@services/exam-list.service";
import { logger } from "@lib/logger";
import {
  getExamListStatus,
  pruneExamCatalogNotInList,
  replaceExamListSnapshot,
  updateExamListStatus,
} from "@db/index";

const SYNC_TTL_MS = 5 * 60 * 1000;

const collectExamList = async (
  endpoint: string | null,
  items: ExamListItem[] = [],
  page = 1,
): Promise<{
  data: ExamListItem[];
  meta: { nextPagination: string; currentPagination: string; dateCreated: string };
}> => {
  let nextPagination = "";
  const source = endpoint ? `EXAM_LIST${endpoint}` : "EXAM_LIST";
  const pageResult = await scrapeExamList(source);
  items.push(...pageResult.data);
  if (page === 1 || page % 10 === 0 || !pageResult.nextPagination) {
    logger.debug("Exam-list sync progress", {
      page,
      pageItems: pageResult.data.length,
      totalItems: items.length,
      hasNext: Boolean(pageResult.nextPagination),
    });
  }

  if (pageResult.nextPagination) {
    return collectExamList(pageResult.nextPagination, items, page + 1);
  }

  nextPagination = pageResult.nextPagination || "";
  return {
    data: items,
    meta: {
      nextPagination,
      currentPagination: endpoint || "",
      dateCreated: new Date().toISOString(),
    },
  };
};

export const syncExamList = async (c: Context) => {
  logger.info("Exam-list sync requested");
  try {
    const now = Date.now();
    const currentStatus = await getExamListStatus();
    if (
      currentStatus?.status === "updating" &&
      currentStatus.started_at &&
      now - Number(currentStatus.started_at) < SYNC_TTL_MS
    ) {
      logger.info("Exam-list sync skipped: already in progress");
      return c.json(
        {
          success: true,
          status: "updating",
          message: "exam-list sync already in progress",
        },
        200,
      );
    }

    await updateExamListStatus("updating");
    logger.info("Exam-list sync accepted");

    void (async () => {
      const startedAt = Date.now();
      try {
        const result = await collectExamList("", []);
        logger.debug("Exam-list sync: saving snapshot", { totalItems: result.data.length });
        await replaceExamListSnapshot({
          items: result.data,
          meta: result.meta,
        });
        await updateExamListStatus("ready");
        await pruneExamCatalogNotInList();
        logger.info(
          `Exam-list sync completed (${result.data.length} items, ${Date.now() - startedAt}ms)`,
        );
      } catch (error: any) {
        const cause = (error as any)?.cause?.message || String((error as any)?.cause || "");
        const errorMessage = cause
          ? `${error?.message || "sync failed"} | cause: ${cause}`
          : error?.message || "sync failed";
        try {
          await updateExamListStatus("failed", errorMessage);
        } catch {}
        logger.error("Exam-list sync failed", {
          error: error?.message || String(error),
          cause,
          stack: error?.stack,
        });
      }
    })();

    return c.json(
      {
        success: true,
        status: "updating",
        message: "exam-list sync started",
      },
      202,
    );
  } catch (error: any) {
    const cause = (error as any)?.cause?.message || String((error as any)?.cause || "");
    const errorMessage = cause
      ? `${error?.message || "sync failed"} | cause: ${cause}`
      : error?.message || "sync failed";
    try {
      await updateExamListStatus("failed", errorMessage);
    } catch {}
    logger.error("Exam-list sync request failed", {
      error: error?.message || String(error),
      cause,
    });
    return c.json(
      {
        success: false,
        message: "something went wrong",
        data: null,
      },
      500,
    );
  }
};
