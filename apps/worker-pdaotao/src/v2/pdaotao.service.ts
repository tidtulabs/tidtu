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
        failedAt: examListStatus.failedAt,
        error: examListStatus.error,
        updatedAt: examListStatus.updatedAt,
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
        phase: examFilesStatus.phase,
        startedAt: examFilesStatus.startedAt,
        lastSuccessAt: examFilesStatus.lastSuccessAt,
        failedAt: examFilesStatus.failedAt,
        error: examFilesStatus.error,
        updatedAt: examFilesStatus.updatedAt,
      })
      .from(examFilesStatus)
      .where(eq(examFilesStatus.id, 1))
      .get()) || null
  );
}

function isListSyncUpdating(syncStatus: SyncStatusSnapshot | null): boolean {
  return (
    syncStatus?.status === "updating" && Date.now() - Number(syncStatus.startedAt || 0) < 300000
  );
}

function isFilesSyncBusy(syncStatus: SyncStatusSnapshot | null): boolean {
  return (
    (syncStatus?.status === "updating" || syncStatus?.status === "waiting_list") &&
    Date.now() - Number(syncStatus.startedAt || 0) < 600000
  );
}

async function triggerSync(c: Context) {
  const listSyncUrl = `${c.env.EXAM_LIST_SYNC_API}/api/v2/exam-list/sync`;
  const filesSyncUrl = `${c.env.EXAM_FILES_SYNC_API}/api/v2/exam-files/sync`;
  const examListToken = (c.env as any).EXAM_LIST_INTERNAL_API_TOKEN;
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
    (async () => {
      // Delay exam-files sync so exam-list has time to start/update first.
      await new Promise((resolve) => setTimeout(resolve, 10000));
      await fetch(filesSyncUrl, { method: "POST", headers: examFilesHeaders });
    })().catch(() => {}),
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

async function getExamListRecords(c: Context): Promise<ExamListRecord[]> {
  const db = getDbV2(c);
  const scope = c.req.query("scope");
  const days = Number((c.env as any).EXAM_LIST_DEFAULT_DAYS || 14);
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

  if (scope === "all") {
    return await examListQuery.orderBy(asc(examList.position)).all();
  }

  return await examListQuery
    .where(or(eq(examCatalog.isNew, 1), gte(examCatalog.uploadDateTs, cutoffTimestamp)))
    .orderBy(asc(examList.position))
    .all();
}

export const getExamListResponse = async (c: Context) => {
  const examListMetaRow = await getExamListMeta(c);
  const listSyncStatus = await getExamListSyncStatus(c);
  const filesSyncStatus = await getExamFilesSyncStatus(c);

  try {
    const latestExam = await fetchFirstExamRow();
    const firstCachedExam = await getFirstCachedExam(c);

    const isSameAsCached =
      !!firstCachedExam &&
      latestExam.title === firstCachedExam.examTitle &&
      latestExam.time === firstCachedExam.uploadDateRaw;

    const examRecords = await getExamListRecords(c);
    const isSyncBusy = isListSyncUpdating(listSyncStatus) || isFilesSyncBusy(filesSyncStatus);

    if (isSameAsCached) {
      return {
        data: examRecords.map(toExamListItem),
        meta: {
          currentPagination: examListMetaRow?.currentPagination ?? null,
          nextPagination: examListMetaRow?.nextPagination ?? null,
          dateCreated: examListMetaRow?.dateCreated ?? null,
          totalCount: examListMetaRow?.totalCount ?? examRecords.length,
          isUpdated: !isSyncBusy,
          canSync: true,
        },
      };
    }

    if (!isSyncBusy) {
      await triggerSync(c);
    }

    return {
      data: examRecords.map(toExamListItem),
      meta: {
        currentPagination: examListMetaRow?.currentPagination ?? null,
        nextPagination: examListMetaRow?.nextPagination ?? null,
        dateCreated: examListMetaRow?.dateCreated ?? null,
        totalCount: examListMetaRow?.totalCount ?? examRecords.length,
        isUpdated: false,
        canSync: true,
      },
    };
  } catch {
    const examRecords = await getExamListRecords(c).catch(() => [] as ExamListRecord[]);
    return {
      data: examRecords.map(toExamListItem),
      meta: {
        currentPagination: examListMetaRow?.currentPagination ?? null,
        nextPagination: examListMetaRow?.nextPagination ?? null,
        dateCreated: examListMetaRow?.dateCreated ?? null,
        totalCount: examListMetaRow?.totalCount ?? examRecords.length,
        isUpdated: true,
        canSync: false,
      },
    };
  }
};

export const getExamStatusResponse = async (c: Context) => {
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
    isUpdated: !isListBusy && !isFilesBusy && overallStatus === "ready",
    status: overallStatus,
    listStatus: listSyncStatus?.status || null,
    filesStatus: filesSyncStatus?.status || null,
    startedAt: listSyncStatus?.startedAt || filesSyncStatus?.startedAt || null,
    elapsed:
      listSyncStatus?.startedAt || filesSyncStatus?.startedAt
        ? now - Number(listSyncStatus?.startedAt || filesSyncStatus?.startedAt)
        : 0,
    lastSuccessAt: listSyncStatus?.lastSuccessAt || null,
    filesLastSuccessAt: filesSyncStatus?.lastSuccessAt || null,
  };
};
