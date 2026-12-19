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

export type Logger = {
  debug: (event: string, context?: Record<string, unknown>) => void;
  info: (event: string, context?: Record<string, unknown>) => void;
  warn: (event: string, context?: Record<string, unknown>) => void;
  error: (event: string, context?: Record<string, unknown>) => void;
};

export function createLogger(env: { LOG_LEVEL?: string } | undefined): Logger {
  const min = getMinLogLevel(env?.LOG_LEVEL);

  return {
    debug: (event, context = {}) => {
      if (min <= LEVEL_WEIGHT.debug) console.debug(event, context);
    },
    info: (event, context = {}) => {
      if (min <= LEVEL_WEIGHT.info) console.info(event, context);
    },
    warn: (event, context = {}) => {
      if (min <= LEVEL_WEIGHT.warn) console.warn(event, context);
    },
    error: (event, context = {}) => {
      if (min <= LEVEL_WEIGHT.error) console.error(event, context);
    },
  };
}
