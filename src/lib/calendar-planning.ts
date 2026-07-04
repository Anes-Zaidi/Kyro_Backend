import type { Tables } from "../types/database.types";

type CalendarEvent = Tables<"calendar_events">;

export function filterAllDayEvents(events: CalendarEvent[]): CalendarEvent[] {
  return events.filter((e) => e.is_all_day === true);
}

export function formatEventNames(events: CalendarEvent[]): string {
  if (events.length === 0) return "";
  return events.map((e) => `"${e.title}"`).join(", ");
}
