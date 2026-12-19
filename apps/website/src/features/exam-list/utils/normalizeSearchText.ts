const VI_DIACRITICS = /[̀-ͯ]/g;
const VI_D = /[đĐ]/g;

export function normalizeSearchText(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(VI_DIACRITICS, "")
    .replace(VI_D, "d")
    .toLowerCase()
    .trim()
    .replace(/s+/g, " ");
}
