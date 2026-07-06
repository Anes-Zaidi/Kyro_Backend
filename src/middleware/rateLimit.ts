import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import type { Request } from "express";
import {
  RATE_LIMIT_AI_ROUTES,
  RATE_LIMIT_DEMO_CHAT,
  RATE_LIMIT_JOURNAL,
  RATE_LIMIT_PLAN,
  RATE_LIMIT_TODAY_CHAT,
} from "../config/rateLimit";

const ONE_HOUR_MS = 60 * 60 * 1000;

const RATE_LIMIT_MESSAGE = {
  error: "Too many requests. Try again in a few minutes.",
};

function clientIp(req: Request): string {
  const ip = req.ip ?? req.socket.remoteAddress ?? "unknown";
  return ipKeyGenerator(ip);
}

function userOrIp(req: Request): string {
  if (req.user?.id) return req.user.id;
  const ip = req.ip ?? req.socket.remoteAddress ?? "unknown";
  return ipKeyGenerator(ip);
}

function createLimiter(max: number, keyFn: (req: Request) => string) {
  return rateLimit({
    windowMs: ONE_HOUR_MS,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: keyFn,
    message: RATE_LIMIT_MESSAGE,
  });
}

/** Landing demo chat — unauthenticated, keyed by IP. */
export const demoChatLimiter = createLimiter(RATE_LIMIT_DEMO_CHAT, clientIp);

/** Today companion + planning triggers. */
export const todayChatLimiter = createLimiter(RATE_LIMIT_TODAY_CHAT, userOrIp);

/** Direct plan endpoint. */
export const planLimiter = createLimiter(RATE_LIMIT_PLAN, userOrIp);

/** Journal autosave + reflection prompt generation. */
export const journalLimiter = createLimiter(RATE_LIMIT_JOURNAL, userOrIp);

/** Brain dump classify, reflection, and other authenticated AI POST/PATCH. */
export const aiAuthenticatedLimiter = createLimiter(
  RATE_LIMIT_AI_ROUTES,
  userOrIp,
);
