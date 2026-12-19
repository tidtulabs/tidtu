type LogLevel = "debug" | "info" | "warn" | "error";

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

function getMinLogLevel(value?: string): number {
  const key = (value || "info").toLowerCase() as LogLevel;
  return LEVEL_WEIGHT[key] ?? LEVEL_WEIGHT.info;
}

function normalizeEnv(
  env: { NODE_ENV?: string } | undefined,
): "dev" | "staging" | "prod" | "unknown" {
  const raw = (env?.NODE_ENV || "").toLowerCase().trim();
  if (["dev", "development", "local"].includes(raw)) return "dev";
  if (["staging", "stage"].includes(raw)) return "staging";
  if (["prod", "production"].includes(raw)) return "prod";
  return "unknown";
}

export type Logger = {
  debug: (event: string, context?: Record<string, unknown>) => void;
  info: (event: string, context?: Record<string, unknown>) => void;
  warn: (event: string, context?: Record<string, unknown>) => void;
  error: (event: string, context?: Record<string, unknown>) => void;
};

export function createLogger(env: { LOG_LEVEL?: string; NODE_ENV?: string } | undefined): Logger {
  const min = getMinLogLevel(env?.LOG_LEVEL);
  const base = {
    service: "worker-pdaotao",
    env: normalizeEnv(env),
  };

  const withBase = (context: Record<string, unknown> = {}) => ({ ...base, ...context });

  return {
    debug: (event, context = {}) => {
      if (min <= LEVEL_WEIGHT.debug) console.debug(event, withBase(context));
    },
    info: (event, context = {}) => {
      if (min <= LEVEL_WEIGHT.info) console.info(event, withBase(context));
    },
    warn: (event, context = {}) => {
      if (min <= LEVEL_WEIGHT.warn) console.warn(event, withBase(context));
    },
    error: (event, context = {}) => {
      if (min <= LEVEL_WEIGHT.error) console.error(event, withBase(context));
    },
  };
}
