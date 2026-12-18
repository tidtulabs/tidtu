-- tidtu-db-v2 (D1) - schema cho api/v2
-- Ghi chú vận hành:
-- - Refresh: UPSERT exam_catalog -> DELETE FROM exam_list -> INSERT exam_list -> UPSERT exam_list_meta + cập nhật exam_cache_status (1 batch atomic).
-- - Sau khi refresh thành công: DELETE FROM exam_catalog WHERE exam_id NOT IN (SELECT exam_id FROM exam_list);
-- - Cache download file (downloadFile:${examId}) dùng KV.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS exam_catalog (
  exam_id          TEXT PRIMARY KEY,
  exam_title       TEXT NOT NULL,
  exam_details_url TEXT NOT NULL,
  upload_date_ts   INTEGER,
  upload_date_raw  TEXT,
  is_new           INTEGER NOT NULL DEFAULT 0,
  pagination       INTEGER,
  row_num          INTEGER,
  updated_at       INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_exam_catalog_new_date ON exam_catalog (is_new DESC, upload_date_ts DESC);
CREATE INDEX IF NOT EXISTS idx_exam_catalog_date ON exam_catalog (upload_date_ts DESC);

CREATE TABLE IF NOT EXISTS exam_list (
  position INTEGER PRIMARY KEY,
  exam_id  TEXT NOT NULL REFERENCES exam_catalog(exam_id)
) WITHOUT ROWID;

CREATE INDEX IF NOT EXISTS idx_exam_list_exam_id ON exam_list (exam_id);

CREATE TABLE IF NOT EXISTS exam_list_meta (
  id              INTEGER PRIMARY KEY CHECK (id = 1),
  total_count     INTEGER NOT NULL DEFAULT 0,
  next_pagination TEXT,
  current_pagination TEXT,
  date_created    TEXT,
  updated_at      INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS exam_cache_status (
  id              INTEGER PRIMARY KEY CHECK (id = 1),
  status          TEXT NOT NULL CHECK (status IN ('updating','ready','failed')),
  started_at      INTEGER,
  last_success_at INTEGER,
  failed_at       INTEGER,
  updated_at      INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS pdaotao_server_status (
  id         INTEGER PRIMARY KEY CHECK (id = 1),
  is_up      INTEGER NOT NULL CHECK (is_up IN (0,1)),
  expires_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS exam_files (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_id       TEXT NOT NULL REFERENCES exam_catalog(exam_id),
  file_name     TEXT,
  file_url      TEXT NOT NULL,
  file_type     TEXT NOT NULL DEFAULT 'unknown' CHECK (file_type IN ('pdf','xlsx','xls','docx','unknown')),
  file_size     INTEGER,
  file_hash     TEXT,
  storage_key   TEXT,
  status        TEXT NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending','downloaded','processing','done','failed','skipped')),
  error_message TEXT,
  downloaded_at INTEGER,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_exam_files_exam_id ON exam_files (exam_id);
CREATE INDEX IF NOT EXISTS idx_exam_files_status ON exam_files (status, updated_at);
CREATE INDEX IF NOT EXISTS idx_exam_files_hash ON exam_files (file_hash);

CREATE TABLE IF NOT EXISTS exam_file_extractions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  file_id     INTEGER NOT NULL REFERENCES exam_files(id) ON DELETE CASCADE,
  content     TEXT,
  page_count  INTEGER,
  word_count  INTEGER,
  meta_json   TEXT,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_exam_file_extractions_file_id ON exam_file_extractions (file_id);
