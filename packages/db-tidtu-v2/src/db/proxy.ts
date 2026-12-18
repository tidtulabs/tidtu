import { drizzle } from "drizzle-orm/sqlite-proxy";

export type SqliteProxyDb = ReturnType<typeof drizzle>;

type D1Like = {
  prepare: (sql: string) => {
    bind: (...params: any[]) => {
      first: () => Promise<Record<string, unknown> | null>;
      all: () => Promise<{ results?: Record<string, unknown>[] }>;
      run: () => Promise<{ meta?: unknown }>;
    };
  };
};

type RestQueryResult = {
  results?: Record<string, unknown>[];
  meta?: unknown;
  success?: boolean;
};

export function createDbFromD1Binding(d1: D1Like): SqliteProxyDb {
  return drizzle({
    async get(sql, params, rowMode = "array") {
      const row = (await d1
        .prepare(sql)
        .bind(...params)
        .first()) as Record<string, unknown> | null;
      if (!row) return undefined;
      if (rowMode === "object") return row as any;
      return Object.values(row) as any[];
    },
    async all(sql, params, rowMode = "array") {
      const res = await d1
        .prepare(sql)
        .bind(...params)
        .all();
      const results = (res.results as Record<string, unknown>[]) || [];
      if (rowMode === "object") return results as any[];
      return results.map((row) => Object.values(row) as any[]);
    },
    async run(sql, params) {
      const res = await d1
        .prepare(sql)
        .bind(...params)
        .run();
      return (res.meta as any) || { success: true };
    },
  });
}

export function createDbFromRestQuery(
  query: (sql: string, params: any[]) => Promise<RestQueryResult | RestQueryResult[]>,
): SqliteProxyDb {
  return drizzle({
    async get(sql, params, rowMode = "array") {
      const response = await query(sql, params);
      const firstResult = Array.isArray(response) ? response[0] : response;
      const results = (firstResult?.results as Record<string, unknown>[]) || [];
      if (rowMode === "object") return (results[0] as any) || undefined;
      return results[0] ? (Object.values(results[0]) as any[]) : undefined;
    },
    async all(sql, params, rowMode = "array") {
      const response = await query(sql, params);
      const firstResult = Array.isArray(response) ? response[0] : response;
      const results = (firstResult?.results as Record<string, unknown>[]) || [];
      if (rowMode === "object") return results as any[];
      return results.map((row) => Object.values(row) as any[]);
    },
    async run(sql, params) {
      const response = await query(sql, params);
      const firstResult = Array.isArray(response) ? response[0] : response;
      return (firstResult?.meta as any) || { success: true };
    },
  });
}
