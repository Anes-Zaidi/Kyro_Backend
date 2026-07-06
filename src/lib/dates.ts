/** Returns YYYY-MM-DD for the given date (defaults to now, UTC). */
export function toDateString(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/** YYYY-MM-DD in the user's timezone (defaults to UTC). */
export function localDateKey(timezone: string | null | undefined, date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone ?? "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * UTC start/end ISO timestamps for a given YYYY-MM-DD day. Used to bound
 * "created today" / "scheduled today" queries.
 */
export function dayBounds(dateStr: string = toDateString()): {
  start: string;
  end: string;
} {
  const start = new Date(`${dateStr}T00:00:00.000Z`);
  const end = new Date(`${dateStr}T23:59:59.999Z`);
  return { start: start.toISOString(), end: end.toISOString() };
}

/** Local midnight–23:59:59.999 on dateStr, expressed as UTC ISO instants. */
export function dayBoundsInTimezone(
  dateStr: string,
  timezone: string | null | undefined,
): { start: string; end: string } {
  if (!timezone || timezone === "UTC") {
    return dayBounds(dateStr);
  }
  const start = zonedLocalTimeToUtc(dateStr, "00:00:00.000", timezone);
  const end = zonedLocalTimeToUtc(dateStr, "23:59:59.999", timezone);
  return { start: start.toISOString(), end: end.toISOString() };
}

function getTimezoneOffsetMs(timeZone: string, date: Date): number {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  const parts = formatter.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value ?? "0");

  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
    date.getMilliseconds(),
  );
  return asUtc - date.getTime();
}

function zonedLocalTimeToUtc(
  dateStr: string,
  time: string,
  timeZone: string,
): Date {
  const [year, month, day] = dateStr.split("-").map(Number);
  const [hour, minute, secondMs] = time.split(":");
  const [second, frac = "0"] = secondMs.split(".");
  const ms = Number(frac.padEnd(3, "0").slice(0, 3));

  let utc = Date.UTC(
    year,
    month - 1,
    day,
    Number(hour),
    Number(minute),
    Number(second),
    ms,
  );

  for (let i = 0; i < 4; i++) {
    const offset = getTimezoneOffsetMs(timeZone, new Date(utc));
    const next =
      Date.UTC(year, month - 1, day, Number(hour), Number(minute), Number(second), ms) -
      offset;
    if (next === utc) break;
    utc = next;
  }

  return new Date(utc);
}

/** ISO instant for local date + time (HH:mm or HH:mm:ss) in the user's timezone. */
export function localDateTimeIso(
  timezone: string | null | undefined,
  dateStr: string,
  hhMm: string,
): string {
  const tz = timezone ?? "UTC";
  const parts = hhMm.split(":");
  const h = parts[0] ?? "00";
  const m = parts[1] ?? "00";
  const s = parts[2]?.split(".")[0] ?? "00";
  const frac = hhMm.includes(".") ? hhMm.split(".")[1]?.slice(0, 3) ?? "0" : "0";
  const time = `${h.padStart(2, "0")}:${m.padStart(2, "0")}:${s.padStart(2, "0")}.${frac.padEnd(3, "0")}`;

  if (tz === "UTC") {
    return new Date(`${dateStr}T${time}Z`).toISOString();
  }
  return zonedLocalTimeToUtc(dateStr, time, tz).toISOString();
}

/** Current local date-time as ISO instant in the user's timezone. */
export function localNowIso(timezone: string | null | undefined): string {
  const dateStr = localDateKey(timezone);
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone ?? "UTC",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(new Date());
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "00";
  const time = `${get("hour")}:${get("minute")}:${get("second")}`;
  return localDateTimeIso(timezone, dateStr, time);
}

export function dayBoundsForDate(
  dateStr?: string,
  timezone?: string | null,
): { start: string; end: string } {
  const d = dateStr ?? toDateString();
  return timezone ? dayBoundsInTimezone(d, timezone) : dayBounds(d);
}

/** Monday-based start of the ISO week containing dateStr, plus 7-day end. */
export function weekBounds(dateStr: string = toDateString()): {
  start: string;
  end: string;
} {
  const base = new Date(`${dateStr}T00:00:00.000Z`);
  const day = base.getUTCDay(); // 0 = Sun
  const diffToMonday = (day + 6) % 7;
  const start = new Date(base);
  start.setUTCDate(base.getUTCDate() - diffToMonday);
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 7);
  return { start: start.toISOString(), end: end.toISOString() };
}

/** Add calendar days in UTC and return YYYY-MM-DD. */
export function addDays(dateStr: string, days: number): string {
  const dt = new Date(`${dateStr}T12:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return toDateString(dt);
}

/** Subtract minutes from an HH:mm string; returns HH:mm (wraps at midnight). */
export function subtractMinutesFromTime(hhMm: string, minutes: number): string {
  const [h, m] = hhMm.slice(0, 5).split(":").map(Number);
  let total = h * 60 + m - minutes;
  if (total < 0) total += 24 * 60;
  total %= 24 * 60;
  const nh = Math.floor(total / 60);
  const nm = total % 60;
  return `${String(nh).padStart(2, "0")}:${String(nm).padStart(2, "0")}`;
}

export type DayPart = "morning" | "afternoon" | "evening";

export type ScheduleSliceItem = {
  id: string;
  title: string;
  start_at: string;
  end_at: string;
  status?: string | null;
};

/** Human-readable local time, e.g. "12:12 PM". */
export function formatLocalTimeLabel(
  timezone: string | null | undefined,
  date = new Date(),
): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: timezone ?? "UTC",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

export function localDayPart(
  timezone: string | null | undefined,
  date = new Date(),
): DayPart {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: timezone ?? "UTC",
      hour: "numeric",
      hour12: false,
    }).format(date),
  );
  if (hour < 12) return "morning";
  if (hour < 18) return "afternoon";
  return "evening";
}

/** Scheduled items whose end time is at or before now. */
export function partitionScheduleByNow<T extends ScheduleSliceItem>(
  schedule: T[],
  nowIso: string,
): { schedulePast: T[]; scheduleUpcoming: T[] } {
  const now = new Date(nowIso).getTime();
  const active = schedule.filter(
    (item) => !item.status || item.status === "scheduled",
  );
  const schedulePast = active.filter(
    (item) => new Date(item.end_at).getTime() <= now,
  );
  const scheduleUpcoming = active.filter(
    (item) => new Date(item.end_at).getTime() > now,
  );
  return { schedulePast, scheduleUpcoming };
}

export function buildTodayTimeContext(
  timezone: string | null | undefined,
  schedule: ScheduleSliceItem[] = [],
  date = new Date(),
) {
  const localDate = localDateKey(timezone, date);
  const currentLocalTime = localNowIso(timezone);
  const { schedulePast, scheduleUpcoming } = partitionScheduleByNow(
    schedule,
    currentLocalTime,
  );
  return {
    localDate,
    currentLocalTime,
    localTimeLabel: formatLocalTimeLabel(timezone, date),
    dayPart: localDayPart(timezone, date),
    timezone: timezone ?? "UTC",
    schedulePast,
    scheduleUpcoming,
  };
}

/** Normalize classifier datetime; date-only strings default to 09:00 local. */
export function normalizeClassifierDatetime(
  iso: string | null | undefined,
  timezone: string | null | undefined,
): string | null {
  if (!iso?.trim()) return null;
  const trimmed = iso.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return localDateTimeIso(timezone, trimmed, "09:00");
  }
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString();
}
