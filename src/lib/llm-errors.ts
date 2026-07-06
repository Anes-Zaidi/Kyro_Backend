export function errorCauseCode(err: unknown): string | null {
  if (!err || typeof err !== "object" || !("cause" in err)) return null;
  const cause = (err as { cause?: unknown }).cause;
  if (!cause || typeof cause !== "object" || !("code" in cause)) return null;
  const code = (cause as { code?: unknown }).code;
  return typeof code === "string" ? code : null;
}

const TRANSIENT_FETCH_CODES = new Set([
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "EPIPE",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_SOCKET",
  "UND_ERR_HEADERS_TIMEOUT",
]);

export function isTransientFetchError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const causeCode = errorCauseCode(err);
  if (causeCode && TRANSIENT_FETCH_CODES.has(causeCode)) return true;
  const msg = err.message.toLowerCase();
  return (
    msg.includes("terminated") ||
    msg.includes("fetch failed") ||
    msg.includes("timeout") ||
    msg.includes("network")
  );
}

export function isLlmParseError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return (
    err.message.includes("No valid JSON matching schema") ||
    err.message.includes("Empty model output") ||
    err.message.includes("Not enough valid intake questions after normalization")
  );
}
