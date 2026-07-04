import { getRedis } from "../../lib/redis";

const TTL_SECONDS = 48 * 60 * 60;

function todayOpeningKey(userId: string, localDate: string): string {
  return `ephemeral:today-opening:${userId}:${localDate}`;
}

export async function getTodayOpeningCached(
  userId: string,
  localDate: string,
): Promise<string | null> {
  const redis = getRedis();
  if (!redis) return null;
  try {
    const value = await redis.get<string>(todayOpeningKey(userId, localDate));
    return typeof value === "string" && value.length > 0 ? value : null;
  } catch {
    return null;
  }
}

export async function setTodayOpeningCached(
  userId: string,
  localDate: string,
  message: string,
): Promise<void> {
  const redis = getRedis();
  if (!redis) return;
  try {
    await redis.set(todayOpeningKey(userId, localDate), message, {
      ex: TTL_SECONDS,
    });
  } catch {
    // degrade silently
  }
}

export async function clearTodayOpeningCached(
  userId: string,
  localDate: string,
): Promise<void> {
  const redis = getRedis();
  if (!redis) return;
  try {
    await redis.del(todayOpeningKey(userId, localDate));
  } catch {
    // degrade silently
  }
}
