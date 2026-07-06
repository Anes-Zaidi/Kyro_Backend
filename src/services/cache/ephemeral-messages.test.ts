import { describe, expect, it, vi, beforeEach } from "vitest";

const redisStore = new Map<string, string>();

vi.mock("../../lib/redis", () => ({
  getRedis: () => ({
    get: vi.fn(async (key: string) => redisStore.get(key) ?? null),
    set: vi.fn(async (key: string, value: string) => {
      redisStore.set(key, value);
      return "OK";
    }),
    del: vi.fn(async (key: string) => {
      redisStore.delete(key);
      return 1;
    }),
  }),
}));

import {
  getTodayOpeningCached,
  setTodayOpeningCached,
} from "./ephemeral-messages";

describe("today opening cache dayPart", () => {
  beforeEach(() => {
    redisStore.clear();
  });

  it("returns cached message only when dayPart matches", async () => {
    await setTodayOpeningCached("user-1", "2026-07-05", {
      message: "Good afternoon!",
      dayPart: "afternoon",
    });

    const hit = await getTodayOpeningCached("user-1", "2026-07-05");
    expect(hit).toEqual({
      message: "Good afternoon!",
      dayPart: "afternoon",
    });
  });

  it("parses legacy string cache as morning dayPart", async () => {
    redisStore.set(
      "ephemeral:today-opening:user-1:2026-07-05",
      "Good morning, Alex.",
    );

    const hit = await getTodayOpeningCached("user-1", "2026-07-05");
    expect(hit).toEqual({
      message: "Good morning, Alex.",
      dayPart: "morning",
    });
  });
});
