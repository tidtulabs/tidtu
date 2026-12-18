import pino, { type Logger, type LoggerOptions } from "pino";

export type AppLogger = Logger;

export function createLogger(options: { service: string; level?: string }): AppLogger {
  const isDev = process.env.NODE_ENV === "dev";
  const isStaging = process.env.NODE_ENV === "staging";
  const level = options.level || process.env.LOG_LEVEL || (isDev || isStaging ? "debug" : "info");

  const baseOptions: LoggerOptions = {
    level,
    base: { service: options.service },
    timestamp: pino.stdTimeFunctions.isoTime,
    serializers: {
      err: pino.stdSerializers.err,
      error: pino.stdSerializers.err,
    },
    redact: {
      paths: [
        "authorization",
        "headers.authorization",
        "req.headers.authorization",
        "token",
        "*.token",
        "secret",
        "*.secret",
        "password",
        "*.password",
        "R2_ACCESS_KEY_ID",
        "R2_SECRET_ACCESS_KEY",
        "CLOUDFLARE_API_TOKEN",
        "EXAM_FILES_INTERNAL_API_TOKEN",
      ],
      censor: "[REDACTED]",
    },
  };

  if (isDev || isStaging) {
    return pino({
      ...baseOptions,
      transport: {
        target: "pino-pretty",
        options: {
          colorize: true,
          translateTime: "SYS:yyyy-mm-dd HH:MM:ss",
          ignore: "pid,hostname",
        },
      },
    });
  }

  return pino(baseOptions);
}
