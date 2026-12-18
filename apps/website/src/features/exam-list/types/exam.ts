export interface ExamItem {
  examTitle: string;
  uploadDate: string;
  examDetailsUrl: string;
  isNew: boolean;
  pagination: number;
  row: number;
}

export type FetchFileResponse = {
  success: boolean;
  data: {
    url: string;
  };
};

export type FetchResponse = {
  success: boolean;
  data: ExamItem[];
  meta: {
    view: "recent" | "all";
    count: number;
    totalCount: number;
    isFresh: boolean;
    isSyncAvailable: boolean;
    syncedAt: string | null;
  };
};
