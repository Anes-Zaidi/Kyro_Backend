export function buildGoogleEventBody(
  title: string,
  description: string | null | undefined,
  startAt: string,
  endAt: string,
  timezone?: string | null,
) {
  const tz = timezone?.trim() || "UTC";
  return {
    summary: title,
    description: description ?? undefined,
    start: { dateTime: startAt, timeZone: tz },
    end: { dateTime: endAt, timeZone: tz },
  };
}
