export function toEpochMs(value?: string | number | null): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const raw = String(value).trim();
  if (!raw) return null;
  const m = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (m) {
    const [, dd, mm, yyyy, hh = "0", mi = "0", ss = "0"] = m;
    const dt = new Date(
      Number(yyyy),
      Number(mm) - 1,
      Number(dd),
      Number(hh),
      Number(mi),
      Number(ss),
    );
    const ts = dt.getTime();
    return Number.isNaN(ts) ? null : ts;
  }
  const ts = Date.parse(raw);
  return Number.isNaN(ts) ? null : ts;
}

export function toAbsoluteExamUrl(fileUrl: string): string {
  const raw = (fileUrl || "").trim();
  if (!raw) return raw;
  if (/^https?:\/\//i.test(raw)) return raw;
  const baseUrl = (process.env.PDAOTAO_BASE_URL || "https://pdaotao.duytan.edu.vn").replace(
    /\/+$/,
    "",
  );
  const path = raw.replace(/^\/+/, "");
  return `${baseUrl}/${path}`;
}
