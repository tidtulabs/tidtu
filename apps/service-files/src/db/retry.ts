const TRANSIENT_DB_ERROR_PATTERNS = [
  "SQLITE_BUSY",
  "database is locked",
  "database is busy",
  "SQLITE_BUSY_SNAPSHOT",
  "D1_ERROR: SQLITE_BUSY",
];

function getErrorText(error: unknown): string {
  const err = error as any;
  const parts = [
    err?.message,
    err?.cause?.message,
    err?.cause?.cause?.message,
    String(err || ""),
    String(err?.cause || ""),
  ];
  return parts.filter(Boolean).join(" | ").toLowerCase();
}

export function isTransientDbError(error: unknown): boolean {
  const text = getErrorText(error);
  return TRANSIENT_DB_ERROR_PATTERNS.some((pattern) => text.includes(pattern.toLowerCase()));
}

export async function withDbRetry<T>(
  operation: () => Promise<T>,
  options?: { retries?: number; baseDelayMs?: number; label?: string },
): Promise<T> {
  const retries = options?.retries ?? 4;
  const baseDelayMs = options?.baseDelayMs ?? 150;

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (!isTransientDbError(error) || attempt === retries) throw error;
      const delay = baseDelayMs * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  throw lastError;
}
