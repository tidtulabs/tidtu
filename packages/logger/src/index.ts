import winston from "winston";

export type AppLogger = winston.Logger;

export function createLogger(options: { service: string; level?: string }): AppLogger {
  const isDev = process.env.NODE_ENV === "dev";
  const isProduction = process.env.NODE_ENV === "production" || process.env.LOG_FORMAT === "json";

  const format = winston.format.combine(
    winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
    winston.format.errors({ stack: true }),
    isProduction
      ? winston.format.json()
      : winston.format.combine(
          winston.format.colorize(),
          winston.format.printf(({ level, message, timestamp, stack, service, ...meta }) => {
            const metaKeys = Object.keys(meta);
            const metaStr = metaKeys.length ? ` ${JSON.stringify(meta)}` : "";
            return `${timestamp} [${level}]${service ? ` [${service}]` : ""}: ${message}${stack ? `\n${stack}` : ""}${metaStr}`;
          }),
        ),
  );

  return winston.createLogger({
    level: options.level || process.env.LOG_LEVEL || (isDev ? "debug" : "info"),
    format,
    defaultMeta: { service: options.service },
    transports: [new winston.transports.Console()],
  });
}
