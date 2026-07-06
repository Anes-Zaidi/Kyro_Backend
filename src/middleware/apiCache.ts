import type { NextFunction, Request, Response } from "express";

/**
 * Authenticated JSON APIs must not return Express ETag 304s — the browser
 * fetch wrapper expects a JSON body on success.
 */
export function apiCacheHeaders(
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  res.set("Cache-Control", "private, no-cache, must-revalidate");
  res.set("Pragma", "no-cache");
  next();
}
