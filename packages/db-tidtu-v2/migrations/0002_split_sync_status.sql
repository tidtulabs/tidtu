-- Split sync status so exam-list and exam-files do not write the same row

CREATE TABLE IF NOT EXISTS exam_list_status (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  status TEXT NOT NULL DEFAULT 'idle',
  started_at INTEGER,
  last_success_at INTEGER,
  failed_at INTEGER,
  error TEXT,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS exam_files_status (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  status TEXT NOT NULL DEFAULT 'idle',
  phase TEXT,
  started_at INTEGER,
  last_success_at INTEGER,
  failed_at INTEGER,
  error TEXT,
  updated_at INTEGER NOT NULL
);

INSERT OR IGNORE INTO exam_list_status (id, status, updated_at)
SELECT 1, COALESCE((SELECT status FROM exam_cache_status WHERE id = 1), 'idle'), CAST(strftime('%s','now') AS INTEGER) * 1000;

INSERT OR IGNORE INTO exam_files_status (id, status, updated_at)
SELECT 1, COALESCE((SELECT status FROM exam_cache_status WHERE id = 1), 'idle'), CAST(strftime('%s','now') AS INTEGER) * 1000;