import "dotenv/config";

import cors from "cors";
import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { chatRouter } from "./routes/chat";
import { profileRouter } from "./routes/profile";
import { goalsRouter } from "./routes/goals";
import { milestonesRouter } from "./routes/milestones";
import { tasksRouter } from "./routes/tasks";
import { calendarRouter } from "./routes/calendar";
import { scheduleRouter } from "./routes/schedule";
import { todayRouter } from "./routes/today";
import { planRouter } from "./routes/plan";
import { brainDumpsRouter } from "./routes/brain-dumps";
import { ideasRouter } from "./routes/ideas";
import { journalRouter } from "./routes/journal";
import { remindersRouter } from "./routes/reminders";
import { preferencesRouter } from "./routes/preferences";
import { notificationsRouter } from "./routes/notifications";
import { integrationsRouter } from "./routes/integrations";
import { billingRouter } from "./routes/billing";
import { billingWebhookHandler } from "./routes/billing-handlers";
import { toursRouter } from "./routes/tours";
import { feedbackRouter } from "./routes/feedback";
import { dictationRouter } from "./routes/dictation";
import { startScheduler } from "./services/notifications/scheduler";
import { normalizeApiError } from "./lib/errors";
import { logError } from "./lib/logger";
import { requestLogger } from "./middleware/requestLogger";
import { apiCacheHeaders } from "./middleware/apiCache";
import { demoChatLimiter } from "./middleware/rateLimit";

const app = express();
app.set("trust proxy", 1);
app.set("etag", false);
const port = Number(process.env.PORT ?? 4000);
const corsOrigin = process.env.CORS_ORIGIN ?? "http://localhost:3000";

app.use(
  cors({
    origin: corsOrigin.split(",").map((origin) => origin.trim()),
  }),
);

app.post(
  "/api/billing/webhook/:provider",
  express.raw({ type: "application/json" }),
  billingWebhookHandler,
);

app.use(express.json({ limit: "1mb" }));
app.use(requestLogger);
app.use("/api", apiCacheHeaders);

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/chat", demoChatLimiter, chatRouter);

app.use("/api/profile", profileRouter);
app.use("/api/goals", goalsRouter);
app.use("/api/milestones", milestonesRouter);
app.use("/api/tasks", tasksRouter);
app.use("/api/calendar", calendarRouter);
app.use("/api/schedule", scheduleRouter);
app.use("/api/today", todayRouter);
app.use("/api/plan", planRouter);
app.use("/api/brain-dumps", brainDumpsRouter);
app.use("/api/ideas", ideasRouter);
app.use("/api/journal", journalRouter);
app.use("/api/reminders", remindersRouter);
app.use("/api/preferences", preferencesRouter);
app.use("/api/notifications", notificationsRouter);
app.use("/api/integrations", integrationsRouter);
app.use("/api/billing", billingRouter);
app.use("/api/tours", toursRouter);
app.use("/api/feedback", feedbackRouter);
app.use("/api/dictation", dictationRouter);

app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  const { status, error, details } = normalizeApiError(err);

  logError("API error", {
    requestId: req.requestId ?? null,
    method: req.method,
    path: req.originalUrl.split("?")[0],
    userId: req.user?.id ?? null,
    status,
    error:
      details ??
      (err instanceof Error ? { message: err.message, stack: err.stack } : err),
  });

  res.status(status).json({ error });
});

app.listen(port, () => {
  console.log(`Kyro backend listening on http://localhost:${port}`);
  startScheduler();
});
