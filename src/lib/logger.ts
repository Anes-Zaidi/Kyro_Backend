type LogLevel = "info" | "error" | "debug";

type LogMeta = Record<string, unknown>;

const isProd = process.env.NODE_ENV === "production";

function write(level: LogLevel, message: string, meta?: LogMeta) {
  const entry = {
    level,
    message,
    timestamp: new Date().toISOString(),
    ...meta,
  };

  if (isProd) {
    const line = JSON.stringify(entry);
    if (level === "error") console.error(line);
    else console.log(line);
    return;
  }

  const prefix = level === "error" ? "ERROR" : level === "debug" ? "DEBUG" : "INFO";
  console.log(`[${prefix}] ${message}`);
  if (meta && Object.keys(meta).length > 0) {
    console.log(JSON.stringify(meta, null, 2));
  }
}

export function logRequest(meta: LogMeta) {
  write("info", "request completed", meta);
}

export function logError(message: string, meta?: LogMeta) {
  write("error", message, meta);
}

export function logDebug(message: string, meta?: LogMeta) {
  if (isProd && process.env.LOG_LEVEL !== "debug") return;
  write("debug", message, meta);
}
