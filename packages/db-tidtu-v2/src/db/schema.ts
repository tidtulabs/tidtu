import { desc, sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const examCatalog = sqliteTable(
  "exam_catalog",
  {
    examId: text("exam_id").primaryKey(),
    examTitle: text("exam_title").notNull(),
    examDetailsUrl: text("exam_details_url").notNull(),
    uploadDateTs: integer("upload_date_ts"),
    uploadDateRaw: text("upload_date_raw"),
    isNew: integer("is_new").notNull().default(0),
    pagination: integer("pagination"),
    rowNum: integer("row_num"),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("idx_exam_catalog_new_date").on(desc(table.isNew), desc(table.uploadDateTs)),
    index("idx_exam_catalog_date").on(desc(table.uploadDateTs)),
  ],
);

// Note: original SQL created this table WITH "WITHOUT ROWID".
// drizzle-orm sqlite-core (rc.6) does not expose WITHOUT ROWID in table config,
// so the baseline SQL was patched manually to preserve it for fresh databases.
export const examList = sqliteTable(
  "exam_list",
  {
    position: integer("position").primaryKey(),
    examId: text("exam_id")
      .notNull()
      .references(() => examCatalog.examId),
  },
  (table) => [index("idx_exam_list_exam_id").on(table.examId)],
);

export const examListMeta = sqliteTable(
  "exam_list_meta",
  {
    id: integer("id").primaryKey(),
    totalCount: integer("total_count").notNull().default(0),
    nextPagination: text("next_pagination"),
    currentPagination: text("current_pagination"),
    dateCreated: text("date_created"),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [check("exam_list_meta_singleton_id", sql`${table.id} = 1`)],
);

export const examCacheStatus = sqliteTable(
  "exam_cache_status",
  {
    id: integer("id").primaryKey(),
    status: text("status", { enum: ["updating", "ready", "failed"] }).notNull(),
    startedAt: integer("started_at"),
    lastSuccessAt: integer("last_success_at"),
    failedAt: integer("failed_at"),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    check("exam_cache_status_singleton_id", sql`${table.id} = 1`),
    check(
      "exam_cache_status_status_check",
      sql`${table.status} in ('updating', 'ready', 'failed')`,
    ),
  ],
);

export const pdaotaoServerStatus = sqliteTable(
  "pdaotao_server_status",
  {
    id: integer("id").primaryKey(),
    isUp: integer("is_up").notNull(),
    expiresAt: integer("expires_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    check("pdaotao_server_status_singleton_id", sql`${table.id} = 1`),
    check("pdaotao_server_status_is_up_check", sql`${table.isUp} in (0, 1)`),
  ],
);

export const examFiles = sqliteTable(
  "exam_files",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    examId: text("exam_id")
      .notNull()
      .references(() => examCatalog.examId),
    fileName: text("file_name"),
    fileUrl: text("file_url").notNull(),
    fileType: text("file_type", {
      enum: ["pdf", "xlsx", "xls", "docx", "unknown"],
    })
      .notNull()
      .default("unknown"),
    fileSize: integer("file_size"),
    fileHash: text("file_hash"),
    storageKey: text("storage_key"),
    status: text("status", {
      enum: ["pending", "downloaded", "processing", "done", "failed", "skipped"],
    })
      .notNull()
      .default("pending"),
    errorMessage: text("error_message"),
    downloadedAt: integer("downloaded_at"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("idx_exam_files_exam_id").on(table.examId),
    index("idx_exam_files_status").on(table.status, table.updatedAt),
    index("idx_exam_files_hash").on(table.fileHash),
    check(
      "exam_files_file_type_check",
      sql`${table.fileType} in ('pdf', 'xlsx', 'xls', 'docx', 'unknown')`,
    ),
    check(
      "exam_files_status_check",
      sql`${table.status} in ('pending', 'downloaded', 'processing', 'done', 'failed', 'skipped')`,
    ),
  ],
);

export const examFileExtractions = sqliteTable(
  "exam_file_extractions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    fileId: integer("file_id")
      .notNull()
      .references(() => examFiles.id, { onDelete: "cascade" }),
    content: text("content"),
    pageCount: integer("page_count"),
    wordCount: integer("word_count"),
    metaJson: text("meta_json"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [index("idx_exam_file_extractions_file_id").on(table.fileId)],
);

export const examListStatus = sqliteTable(
  "exam_list_status",
  {
    id: integer("id").primaryKey(),
    status: text("status").notNull().default("idle"),
    startedAt: integer("started_at"),
    lastSuccessAt: integer("last_success_at"),
    failedAt: integer("failed_at"),
    error: text("error"),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [check("exam_list_status_singleton_id", sql`${table.id} = 1`)],
);

export const examFilesStatus = sqliteTable(
  "exam_files_status",
  {
    id: integer("id").primaryKey(),
    status: text("status").notNull().default("idle"),
    phase: text("phase"),
    startedAt: integer("started_at"),
    lastSuccessAt: integer("last_success_at"),
    failedAt: integer("failed_at"),
    error: text("error"),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [check("exam_files_status_singleton_id", sql`${table.id} = 1`)],
);

export type ExamCatalog = typeof examCatalog.$inferSelect;
export type NewExamCatalog = typeof examCatalog.$inferInsert;
export type ExamList = typeof examList.$inferSelect;
export type NewExamList = typeof examList.$inferInsert;
export type ExamListMeta = typeof examListMeta.$inferSelect;
export type NewExamListMeta = typeof examListMeta.$inferInsert;
export type ExamCacheStatus = typeof examCacheStatus.$inferSelect;
export type NewExamCacheStatus = typeof examCacheStatus.$inferInsert;
export type PdaotaoServerStatus = typeof pdaotaoServerStatus.$inferSelect;
export type NewPdaotaoServerStatus = typeof pdaotaoServerStatus.$inferInsert;
export type ExamFile = typeof examFiles.$inferSelect;
export type NewExamFile = typeof examFiles.$inferInsert;
export type ExamFileExtraction = typeof examFileExtractions.$inferSelect;
export type NewExamFileExtraction = typeof examFileExtractions.$inferInsert;
export type ExamListStatus = typeof examListStatus.$inferSelect;
export type NewExamListStatus = typeof examListStatus.$inferInsert;
export type ExamFilesStatus = typeof examFilesStatus.$inferSelect;
export type NewExamFilesStatus = typeof examFilesStatus.$inferInsert;
