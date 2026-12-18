import { Miniflare } from "miniflare";
import { mkdirSync } from "fs";
import { resolve } from "path";

let mf: Miniflare | null = null;
let d1Instance: any = null;

const D1_PERSIST_DIR =
  process.env.D1_PERSIST_DIR || resolve(__dirname, "../../../../.localdata/v3/d1");
const D1_DATABASE_ID =
  process.env.CLOUDFLARE_D1_DATABASE_ID ||
  process.env.CLOUDFLARE_DATABASE_ID ||
  "65f3ced5-43a4-4dd9-9626-f3e7ab148549";

export async function getMiniflareD1(): Promise<any> {
  if (d1Instance) return d1Instance;
  if (!mf) {
    mkdirSync(D1_PERSIST_DIR, { recursive: true });
    mf = new Miniflare({
      modules: [
        {
          type: "ESModule",
          path: "mf-bootstrap.mjs",
          contents: 'export default { fetch() { return new Response("ok"); } }',
        },
      ],
      d1Databases: { DB: D1_DATABASE_ID, [D1_DATABASE_ID]: D1_DATABASE_ID },
      d1Persist: D1_PERSIST_DIR,
    });
  }
  d1Instance = await mf.getD1Database("DB");
  return d1Instance;
}
