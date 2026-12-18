import { queryOptions, useQuery } from "@tanstack/vue-query";
import { HttpError } from "./httpError";
import type { QueryConfig } from "@/lib/query";
import type { FetchResponse } from "../types/exam";

export const getExamList = async (view?: "recent" | "all"): Promise<FetchResponse> => {
  const response = await fetch(
    `${import.meta.env.VITE_GATEWAY_SERVICE}/api/v2/pdaotao/exams${view === "all" ? "?view=all" : "?view=recent"}`,
    { credentials: "include" },
  );
  if (!response.ok) {
    let errMsg = "Có lỗi xảy ra";
    let typeError: string | null = null;
    try {
      const data = await response.json();
      typeError = data.typeError || null;
      if (response.status === 429) {
        errMsg = "Yêu cầu quá thường xuyên";
      } else {
        errMsg = data.message || errMsg;
      }
    } catch (_) {}
    throw new HttpError(errMsg, response.status, typeError);
  }
  return response.json();
};

export const getExamListQueryOptions = (view?: "recent" | "all") => {
  return queryOptions({
    queryKey: view === "all" ? ["get-exam-list", "all"] : ["get-exam-list", "recent"],
    queryFn: () => getExamList(view),
  });
};

type UseExamListOptions = {
  queryConfig?: QueryConfig<typeof getExamListQueryOptions>;
};

export function useExamListQuery({ queryConfig = {} }: UseExamListOptions = {}) {
  return useQuery({
    ...getExamListQueryOptions(),
    ...queryConfig,
  });
}

export type UpdateStatusResponse = {
  isFresh: boolean;
  overallStatus: "updating" | "ready" | "failed" | "waiting_list" | null;
  examList: {
    status: "idle" | "updating" | "ready" | "failed" | null;
    startedAt: number | null;
    lastSuccessAt: number | null;
  };
  examFiles: {
    status: "idle" | "updating" | "waiting_list" | "ready" | "failed" | null;
    startedAt: number | null;
    lastSuccessAt: number | null;
  };
  elapsedMs: number;
};

export const checkExamListUpdate = async (): Promise<UpdateStatusResponse> => {
  const response = await fetch(
    `${import.meta.env.VITE_GATEWAY_SERVICE}/api/v2/pdaotao/exams/status`,
    { credentials: "include" },
  );
  const json = await response.json();
  return json.data;
};
