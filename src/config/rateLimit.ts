function envInt(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const RATE_LIMIT_DEMO_CHAT = envInt("RATE_LIMIT_DEMO_CHAT", 15);
export const RATE_LIMIT_TODAY_CHAT = envInt("RATE_LIMIT_TODAY_CHAT", 60);
export const RATE_LIMIT_PLAN = envInt("RATE_LIMIT_PLAN", 20);
export const RATE_LIMIT_JOURNAL = envInt("RATE_LIMIT_JOURNAL", 120);
export const RATE_LIMIT_AI_ROUTES = envInt("RATE_LIMIT_AI_ROUTES", 60);
