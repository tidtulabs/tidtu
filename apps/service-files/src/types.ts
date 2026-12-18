export interface Env {
  DB: D1Database;
  BUCKET: R2Bucket;
  ASSETS: Fetcher;
  CORS_ORIGINS?: string;
  BEARER_TOKEN?: string;
  PDT_USER?: string;
  PDT_PASS?: string;
}

export interface ScrapedExam {
  examId: string;
  examTitle: string;
  fileUrl: string;
  fileName: string;
  uploadDate: string;
  pagination: number;
  row: number;
}

export type FileType = "pdf" | "docx" | "xlsx" | "xls" | "unknown";
export type FileStatus = "pending" | "downloading" | "downloaded" | "done" | "failed";
