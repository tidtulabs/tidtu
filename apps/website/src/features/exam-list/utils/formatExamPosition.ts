export function formatExamPosition(pagination: number | string, row: number | string): string {
  const pad2 = (value: number | string) => String(value).padStart(2, "0");
  return `${pad2(pagination)}:${pad2(row)}`;
}
