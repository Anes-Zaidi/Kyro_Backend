import { Redis } from "@upstash/redis";

let client: Redis | null | undefined;

function isConfigured(): boolean {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  return Boolean(url && token);
}

/** Returns Upstash client, or null when env vars are missing. */
export function getRedis(): Redis | null {
  if (client !== undefined) return client;
  if (!isConfigured()) {
    client = null;
    return client;
  }
  try {
    client = Redis.fromEnv({ keepAlive: true });
  } catch {
    client = null;
  }
  return client;
}
