import { randomUUID } from "crypto";
import type { NextFunction, Request, Response } from "express";
import { logDebug, logRequest } from "../lib/logger";

const REDACT_KEYS = new Set([
  "content",
  "raw_content",
  "access_token",
  "refresh_token",
  "token",
  "password",
]);

function redactBody(body: unknown): unknown {
  if (!body || typeof body !== "object" || Array.isArray(body)) return body;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(body as Record<string, unknown>)) {
    out[key] = REDACT_KEYS.has(key) ? "[redacted]" : value;
  }
  return out;
}

export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const requestId = randomUUID();
  req.requestId = requestId;
  const start = Date.now();

  res.on("finish", () => {
    const durationMs = Date.now() - start;
    const path = req.originalUrl.split("?")[0];
    const meta = {
      requestId,
      method: req.method,
      path,
      userId: req.user?.id ?? null,
      statusCode: res.statusCode,
      durationMs,
    };

    if (path === "/health") {
      logDebug("health check", meta);
      return;
    }

    if (res.statusCode >= 400 && req.body && Object.keys(req.body).length > 0) {
      logRequest({ ...meta, body: redactBody(req.body) });
      return;
    }

    logRequest(meta);
  });

  next();
}
