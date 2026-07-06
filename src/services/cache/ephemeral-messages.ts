import type { DayPart } from "../../lib/dates";
import { getRedis } from "../../lib/redis";

const TTL_SECONDS = 48 * 60 * 60;

export type TodayOpeningCache = {
  message: string;
  dayPart: DayPart;
};

function todayOpeningKey(userId: string, localDate: string): string {
  return `ephemeral:today-opening:${userId}:${localDate}`;
}

function parseCachedValue(value: unknown): TodayOpeningCache | null {
  if (typeof value === "string" && value.length > 0) {
    try {
      const parsed = JSON.parse(value) as TodayOpeningCache;
      if (parsed?.message && parsed?.dayPart) return parsed;
    } catch {
      return { message: value, dayPart: "morning" };
    }
  }
  if (
    value &&
    typeof value === "object" &&
    "message" in value &&
    "dayPart" in value
  ) {
    const parsed = value as TodayOpeningCache;
    if (typeof parsed.message === "string" && parsed.message.length > 0) {
      return parsed;
    }
  }
  return null;
}

export async function getTodayOpeningCached(
  userId: string,
  localDate: string,
): Promise<TodayOpeningCache | null> {
  const redis = getRedis();
  if (!redis) return null;
  try {
    const value = await redis.get(todayOpeningKey(userId, localDate));
    return parseCachedValue(value);
  } catch {
    return null;
  }
}

export async function setTodayOpeningCached(
  userId: string,
  localDate: string,
  cache: TodayOpeningCache,
): Promise<void> {
  const redis = getRedis();
  if (!redis) return;
  try {
    await redis.set(todayOpeningKey(userId, localDate), JSON.stringify(cache), {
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
