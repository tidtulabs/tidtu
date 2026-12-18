import Cloudflare from "cloudflare";
import {
  createDbFromD1Binding,
  createDbFromRestQuery,
  type SqliteProxyDb,
} from "db-tidtu-v2/proxy";
import { getMiniflareD1 } from "@lib/miniflare";
import { logger } from "@lib/logger";

export type Db = SqliteProxyDb;

let dbPromise: Promise<Db> | null = null;

function getRemoteClient() {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID || "";
  const databaseId =
    process.env.CLOUDFLARE_D1_DATABASE_ID ||
    process.env.CLOUDFLARE_DATABASE_ID ||
    "65f3ced5-43a4-4dd9-9626-f3e7ab148549";
  const apiToken = process.env.CLOUDFLARE_API_TOKEN;
  const apiEmail = process.env.CLOUDFLARE_EMAIL;
  const apiKey = process.env.CLOUDFLARE_API_KEY;

  let client: Cloudflare | null = null;
  if (apiEmail && apiKey) {
    client = new Cloudflare({ apiEmail, apiKey });
  } else if (apiToken) {
    client = new Cloudflare({ apiToken });
  }

  return { accountId, databaseId, client };
}

async function createDb(): Promise<Db> {
  const { accountId, databaseId, client } = getRemoteClient();
  const isDevMode = process.env.NODE_ENV === "dev" || !client;

  logger.info(`D1 connected (${isDevMode ? "local" : "remote"}, db ...${databaseId.slice(-6)})`);

  if (isDevMode) {
    const d1 = await getMiniflareD1();
    return createDbFromD1Binding(d1);
  }

  if (!client) throw new Error("D1 client is not configured");

  return createDbFromRestQuery(async (sql, params) => {
    const response = await client.d1.database.query(databaseId, {
      account_id: accountId,
      sql,
      params,
    });
    return response as any;
  });
}

export async function getDb(): Promise<Db> {
  if (!dbPromise) dbPromise = createDb();
  return dbPromise;
}
