export function validateSchedulePatch(
  existing: { locked: boolean | null; start_at: string; end_at: string },
  patch: { start_at?: string; end_at?: string },
): { startAt: string; endAt: string } {
  if (existing.locked) {
    const err = new Error("This schedule block is locked and cannot be edited");
    (err as Error & { status?: number }).status = 409;
    throw err;
  }

  const startAt = patch.start_at ?? existing.start_at;
  const endAt = patch.end_at ?? existing.end_at;
  if (new Date(endAt) <= new Date(startAt)) {
    const err = new Error("end_at must be after start_at");
    (err as Error & { status?: number }).status = 400;
    throw err;
  }

  return { startAt, endAt };
}
