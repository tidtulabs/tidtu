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
const log = logger.child({ component: "exam-list-sync" });

async function invalidateExamListCache(): Promise<void> {
  const baseUrl = process.env.PDAOTAO_GATEWAY_API;
  if (!baseUrl) {
    log.warn("exam-list.cache.invalidate_skipped_missing_PDAOTAO_GATEWAY_API");
    return;
  }

  const token = process.env.PDAOTAO_INTERNAL_API_TOKEN;
  const endpoint = `${baseUrl.replace(/\/+$/, "")}/api/v2/pdaotao/exam-list/cache/invalidate`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`invalidate exam list cache failed: ${response.status} ${body}`.trim());
  }

  log.info({ endpoint }, "exam-list.cache.invalidated");
}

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
    log.debug(
      {
        page,
        pageItems: pageResult.data.length,
        totalItems: items.length,
        hasNext: Boolean(pageResult.nextPagination),
      },
      "exam-list.sync.progress",
    );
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
  log.info("exam-list.sync.requested");
  try {
    const now = Date.now();
    const currentStatus = await getExamListStatus();
    if (
      currentStatus?.status === "updating" &&
      currentStatus.started_at &&
      now - Number(currentStatus.started_at) < SYNC_TTL_MS
    ) {
      log.info({ status: currentStatus.status }, "exam-list.sync.skipped");
      return c.json(
        {
          success: true,
          status: "updating",
          message: "Exam list sync is already in progress",
        },
        200,
      );
    }

    await updateExamListStatus("updating");
    log.info("exam-list.sync.accepted");

    void (async () => {
      const startedAt = Date.now();
      try {
        const result = await collectExamList("", []);
        log.debug({ totalItems: result.data.length }, "exam-list.sync.snapshot_saving");
        await replaceExamListSnapshot({
          items: result.data,
          meta: result.meta,
        });
        await updateExamListStatus("ready");
        await pruneExamCatalogNotInList();
        try {
          await invalidateExamListCache();
        } catch (error: any) {
          log.warn(
            { err: error, error: error?.message || String(error) },
            "exam-list.cache.invalidate_failed",
          );
        }
        log.info(
          { totalItems: result.data.length, durationMs: Date.now() - startedAt },
          "exam-list.sync.completed",
        );
      } catch (error: any) {
        const cause = (error as any)?.cause?.message || String((error as any)?.cause || "");
        const errorMessage = cause
          ? `${error?.message || "sync failed"} | cause: ${cause}`
          : error?.message || "sync failed";
        try {
          await updateExamListStatus("failed", errorMessage);
        } catch {}
        log.error({ err: error, cause: cause || undefined }, "exam-list.sync.failed");
      }
    })();

    return c.json(
      {
        success: true,
        status: "updating",
        message: "Exam list sync started",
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
    log.error({ err: error, cause: cause || undefined }, "exam-list.sync.request_failed");
    return c.json(
      {
        success: false,
        message: "Internal server error",
        data: null,
      },
      500,
    );
  }
};
