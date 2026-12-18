import { drizzle } from "drizzle-orm/d1";
import { Context } from "hono";

export function getDbV2(c: Context) {
  return drizzle((c.env as any).TIDTU_DB_V2);
}
