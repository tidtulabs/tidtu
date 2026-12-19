import { Context } from "hono";
import { scrapingData } from "lib/cheerio";
import { BASE_URL } from "utils/base-url";
import { createLogger } from "v2/logger";

const FILE_EXT_RE = /\.(pdf|docx?|xlsx?|odt|ods|odp|odg)(?:$|[?#])/i;
const CACHE_TTL_SECONDS = 60 * 60 * 24;

function normalizeDownloadPath(href?: string | null): string | null {
  const raw = (href || "").trim();
  if (!raw) return null;

  try {
    const parsed =
      raw.startsWith("http://") || raw.startsWith("https://")
        ? new URL(raw)
        : new URL(raw, `${BASE_URL}/`);

    if (parsed.host !== new URL(BASE_URL).host) return null;

    const path = `${parsed.pathname.replace(/^\/+/, "")}${parsed.search}${parsed.hash}`;
    return path || null;
  } catch {
    return null;
  }
}

function toAbsoluteUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return new URL(pathOrUrl.replace(/^\/+/, ""), `${BASE_URL}/`).toString();
}

function hasAllowedFileExtension(pathOrUrl: string): boolean {
  return FILE_EXT_RE.test(pathOrUrl);
}

async function hasAllowedFileContentType(pathOrUrl: string): Promise<boolean> {
  try {
    const headRes = await fetch(toAbsoluteUrl(pathOrUrl), { method: "HEAD" });
    const contentType = (headRes.headers.get("content-type") || "").toLowerCase();
    return ["application/pdf", "application/vnd", "application/msword", "spreadsheetml"].some((t) =>
      contentType.includes(t),
    );
  } catch {
    return false;
  }
}

async function scrapeDownloadPath(detailEndpoint: string): Promise<string | null> {
  const scraping = await scrapingData(detailEndpoint);
  if (!scraping.success) {
    throw new Error(scraping.message || "Failed to scrape exam detail page");
  }
  if (!scraping.data) return null;

  const $ = scraping.data;
  const href = $(".border_main")
    .find("table")
    .find("tr")
    .first()
    .find("td")
    .find("tr")
    .find("a")
    .eq(1)
    .attr("href");
  if (!href) {
    throw new Error("File url not found in the page.");
  }

  return normalizeDownloadPath(href);
}

export async function resolveExamDownloadLinkV2(
  c: Context,
  examId: string,
  detailEndpoint?: string,
): Promise<string | null> {
  const log = createLogger(c.env as { LOG_LEVEL?: string });
  const cacheKey = `exam:direct-download-url:${examId}`;
  const kv = (c.env as any).TIDTU_KV_V2 as KVNamespace | undefined;

  if (!kv) {
    log.debug("v2.exam-download.cache.disabled", { examId, cacheKey });
  } else {
    try {
      const cachedUrl = await kv.get(cacheKey);
      if (typeof cachedUrl === "string" && /^https?:\/\//i.test(cachedUrl)) {
        log.info("v2.exam-download.source.cache_hit", { examId, cacheKey });
        return cachedUrl;
      }
    } catch (err) {
      log.warn("v2.exam-download.cache.read_failed", {
        examId,
        cacheKey,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const endpoint = detailEndpoint || `EXAM_LIST_Detail/?ID=${examId}&lang=VN`;
  const downloadPath = await scrapeDownloadPath(endpoint);
  if (!downloadPath) {
    log.warn("v2.exam-download.source.not_found", { examId, detailEndpoint: endpoint });
    return null;
  }

  const downloadUrl = toAbsoluteUrl(downloadPath);
  const isValid =
    hasAllowedFileExtension(downloadUrl) || (await hasAllowedFileContentType(downloadUrl));
  if (!isValid) {
    log.warn("v2.exam-download.source.invalid", {
      examId,
      detailEndpoint: endpoint,
      downloadUrl,
    });
    return null;
  }

  if (kv) {
    try {
      await kv.put(cacheKey, downloadUrl, { expirationTtl: CACHE_TTL_SECONDS });
      log.info("v2.exam-download.source.cached", {
        examId,
        cacheKey,
        detailEndpoint: endpoint,
        downloadUrl,
      });
    } catch (err) {
      log.warn("v2.exam-download.cache.write_failed", {
        examId,
        cacheKey,
        detailEndpoint: endpoint,
        downloadUrl,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return downloadUrl;
}
