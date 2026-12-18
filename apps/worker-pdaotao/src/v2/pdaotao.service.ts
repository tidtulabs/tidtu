import { asc, eq, gte, or } from "drizzle-orm";
import {
  examCatalog,
  examFilesStatus,
  examList,
  examListMeta,
  examListStatus,
} from "db-tidtu-v2/schema";
import { Context } from "hono";
import { getDbV2 } from "v2/db";
import { createLogger } from "v2/logger";
import { fetchFirstExamRow } from "services/pdaotao";

type ExamListItem = {
  examId: string;
  examTitle: string;
  examDetailsUrl: string;
  uploadDate: string | null;
  isNew: boolean;
  pagination: number | null;
  row: number | null;
};

type ExamListRecord = {
  examId: string;
  examTitle: string;
  examDetailsUrl: string;
  uploadDateRaw: string | null;
  isNew: number;
  pagination: number | null;
  rowNum: number | null;
};

type SyncStatusSnapshot = {
  status?: string | null;
  startedAt?: number | null;
};

const LIST_SYNC_TTL_MS = 5 * 60 * 1000;
const FILES_SYNC_TTL_MS = 10 * 60 * 1000;
const EXAM_LIST_CACHE_TTL_SECONDS = 60;

type ExamListView = "all" | "recent";

function getExamListView(c: Context): ExamListView {
  return c.req.query("view") === "all" ? "all" : "recent";
}

function getExamListCacheKey(view: ExamListView): string {
  return `exam-list:${view}`;
}

function toExamListItem(record: ExamListRecord): ExamListItem {
  return {
    examId: record.examId,
    examTitle: record.examTitle,
    examDetailsUrl: record.examDetailsUrl,
    uploadDate: record.uploadDateRaw ?? null,
    isNew: Boolean(record.isNew),
    pagination: record.pagination ?? null,
    row: record.rowNum ?? null,
  };
}

async function getExamListMeta(c: Context) {
  const db = getDbV2(c);
  return (
    (await db
      .select({
        totalCount: examListMeta.totalCount,
        nextPagination: examListMeta.nextPagination,
        currentPagination: examListMeta.currentPagination,
        dateCreated: examListMeta.dateCreated,
        updatedAt: examListMeta.updatedAt,
      })
      .from(examListMeta)
      .where(eq(examListMeta.id, 1))
      .get()) || null
  );
}

async function getExamListSyncStatus(c: Context) {
  const db = getDbV2(c);
  return (
    (await db
      .select({
        status: examListStatus.status,
        startedAt: examListStatus.startedAt,
        lastSuccessAt: examListStatus.lastSuccessAt,
      })
      .from(examListStatus)
      .where(eq(examListStatus.id, 1))
      .get()) || null
  );
}

async function getExamFilesSyncStatus(c: Context) {
  const db = getDbV2(c);
  return (
    (await db
      .select({
        status: examFilesStatus.status,
        startedAt: examFilesStatus.startedAt,
        lastSuccessAt: examFilesStatus.lastSuccessAt,
      })
      .from(examFilesStatus)
      .where(eq(examFilesStatus.id, 1))
      .get()) || null
  );
}

function isListSyncUpdating(syncStatus: SyncStatusSnapshot | null): boolean {
  return (
    syncStatus?.status === "updating" &&
    Date.now() - Number(syncStatus.startedAt || 0) < LIST_SYNC_TTL_MS
  );
}

function isFilesSyncBusy(syncStatus: SyncStatusSnapshot | null): boolean {
  return (
    (syncStatus?.status === "updating" || syncStatus?.status === "waiting_list") &&
    Date.now() - Number(syncStatus.startedAt || 0) < FILES_SYNC_TTL_MS
  );
}

async function triggerSync(c: Context) {
  const listSyncUrl = `${c.env.EXAM_LIST_SYNC_API}/api/v2/exam-list/sync`;
  const filesSyncUrl = `${c.env.EXAM_FILES_SYNC_API}/api/v2/exam-files/sync`;
  const examListToken = (c.env as any).WORKER_INTERNAL_API_TOKEN;
  const examFilesToken = (c.env as any).EXAM_FILES_INTERNAL_API_TOKEN;
  const examListHeaders: Record<string, string> = examListToken
    ? { Authorization: `Bearer ${examListToken}` }
    : {};
  const examFilesHeaders: Record<string, string> = examFilesToken
    ? { Authorization: `Bearer ${examFilesToken}` }
    : {};

  c.executionCtx.waitUntil(
    fetch(listSyncUrl, { method: "POST", headers: examListHeaders }).catch(() => {}),
  );
  c.executionCtx.waitUntil(
    fetch(filesSyncUrl, { method: "POST", headers: examFilesHeaders }).catch(() => {}),
  );
}

async function getFirstCachedExam(c: Context) {
  const db = getDbV2(c);
  return (
    (await db
      .select({
        examTitle: examCatalog.examTitle,
        uploadDateRaw: examCatalog.uploadDateRaw,
      })
      .from(examList)
      .innerJoin(examCatalog, eq(examCatalog.examId, examList.examId))
      .orderBy(asc(examList.position))
      .limit(1)
      .get()) || null
  );
}

async function getExamListRecords(c: Context, view: ExamListView): Promise<ExamListRecord[]> {
  const db = getDbV2(c);
  const days = Number((c.env as any).EXAM_LIST_DEFAULT_DAYS || 7);
  const cutoffTimestamp = Date.now() - days * 24 * 60 * 60 * 1000;

  const examListQuery = db
    .select({
      examId: examCatalog.examId,
      examTitle: examCatalog.examTitle,
      examDetailsUrl: examCatalog.examDetailsUrl,
      uploadDateRaw: examCatalog.uploadDateRaw,
      isNew: examCatalog.isNew,
      pagination: examCatalog.pagination,
      rowNum: examCatalog.rowNum,
    })
    .from(examList)
    .innerJoin(examCatalog, eq(examCatalog.examId, examList.examId));

  if (view === "all") {
    return await examListQuery.orderBy(asc(examList.position)).all();
  }

  return await examListQuery
    .where(or(eq(examCatalog.isNew, 1), gte(examCatalog.uploadDateTs, cutoffTimestamp)))
    .orderBy(asc(examList.position))
    .all();
}

export const getExamListResponse = async (c: Context) => {
  const log = createLogger(c.env as { LOG_LEVEL?: string });
  const view = getExamListView(c);
  const cacheKey = getExamListCacheKey(view);
  const kv = (c.env as any).TIDTU_KV_V2;

  const cached = await kv?.get(cacheKey, "json").catch(() => null);
  if (cached) {
    log.info("v2.exam-list.cache_hit", { view, cacheKey });
    return cached;
  }

  log.info("v2.exam-list.cache_miss", { view, cacheKey });

  const examListMeta = await getExamListMeta(c);
  const listSyncStatus = await getExamListSyncStatus(c);
  const filesSyncStatus = await getExamFilesSyncStatus(c);

  try {
    const [firstCachedExam, latestExam] = await Promise.all([
      getFirstCachedExam(c),
      fetchFirstExamRow(),
    ]);

    const isSameAsCached =
      !!firstCachedExam &&
      latestExam.title === firstCachedExam.examTitle &&
      latestExam.time === firstCachedExam.uploadDateRaw;

    const examRecords = await getExamListRecords(c, view);
    const isSyncBusy = isListSyncUpdating(listSyncStatus) || isFilesSyncBusy(filesSyncStatus);

    if (isSameAsCached) {
      const result = {
        data: examRecords.map(toExamListItem),
        meta: {
          view,
          count: examRecords.length,
          totalCount: examListMeta?.totalCount ?? examRecords.length,
          isFresh: !isSyncBusy,
          isSyncAvailable: true,
          syncedAt: examListMeta?.dateCreated ?? null,
        },
      };
      await kv
        ?.put(cacheKey, JSON.stringify(result), { expirationTtl: EXAM_LIST_CACHE_TTL_SECONDS })
        .catch(() => {});
      log.info("v2.exam-list.response", {
        view,
        cache: "miss",
        sameAsSource: true,
        isSyncBusy,
        itemCount: result.data.length,
      });
      return result;
    }

    if (!isSyncBusy) {
      await triggerSync(c);
      log.info("v2.exam-list.sync_triggered", { view });
    }

    const result = {
      data: examRecords.map(toExamListItem),
      meta: {
        view,
        count: examRecords.length,
        totalCount: examListMeta?.totalCount ?? examRecords.length,
        isFresh: false,
        canTriggerSync: true,
        syncedAt: examListMeta?.dateCreated ?? null,
      },
    };
    await kv
      ?.put(cacheKey, JSON.stringify(result), { expirationTtl: EXAM_LIST_CACHE_TTL_SECONDS })
      .catch(() => {});
    log.info("v2.exam-list.response", {
      view,
      cache: "miss",
      sameAsSource: false,
      isSyncBusy,
      itemCount: result.data.length,
    });
    return result;
  } catch (error: any) {
    log.warn("v2.exam-list.refresh_failed", { view, error: error?.message || String(error) });
    const examRecords = await getExamListRecords(c, view).catch(() => [] as ExamListRecord[]);
    return {
      data: examRecords.map(toExamListItem),
      meta: {
        view,
        count: examRecords.length,
        totalCount: examListMeta?.totalCount ?? examRecords.length,
        isFresh: true,
        isSyncAvailable: false,
        syncedAt: examListMeta?.dateCreated ?? null,
      },
    };
  }
};

export const getExamListStatusResponse = async (c: Context) => {
  const listSyncStatus = await getExamListSyncStatus(c);
  const filesSyncStatus = await getExamFilesSyncStatus(c);
  const now = Date.now();

  const isListBusy = isListSyncUpdating(listSyncStatus);
  const isFilesBusy = isFilesSyncBusy(filesSyncStatus);
  const overallStatus = isListBusy
    ? "updating"
    : isFilesBusy
      ? filesSyncStatus?.status || "updating"
      : listSyncStatus?.status || filesSyncStatus?.status || null;

  return {
    isFresh: !isListBusy && !isFilesBusy && overallStatus === "ready",
    overallStatus,
    examList: {
      status: listSyncStatus?.status || null,
      startedAt: listSyncStatus?.startedAt || null,
      lastSuccessAt: listSyncStatus?.lastSuccessAt || null,
    },
    examFiles: {
      status: filesSyncStatus?.status || null,
      startedAt: filesSyncStatus?.startedAt || null,
      lastSuccessAt: filesSyncStatus?.lastSuccessAt || null,
    },
    elapsedMs:
      listSyncStatus?.startedAt || filesSyncStatus?.startedAt
        ? now - Number(listSyncStatus?.startedAt || filesSyncStatus?.startedAt)
        : 0,
  };
};

export const invalidateExamListCache = async (c: Context) => {
  const log = createLogger(c.env as { LOG_LEVEL?: string });
  const kv = (c.env as any).TIDTU_KV_V2;
  const keys = [getExamListCacheKey("recent"), getExamListCacheKey("all")];

  await Promise.all(keys.map((key) => kv?.delete(key).catch(() => {})));

  log.warn("v2.exam-list.cache_invalidated", { keys });
  return { deletedKeys: keys };
};
