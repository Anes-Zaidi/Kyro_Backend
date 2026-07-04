import { Router } from "express";
import { requireAuth } from "../../middleware/auth";
import { ah } from "../../lib/asyncHandler";
import { supabaseAdmin } from "../../lib/supabase";
import { deleteConnection } from "../../services/db/oauth";
import {
  exchangeCode,
  getAuthUrl,
  isGoogleConfigured,
  syncWeek,
} from "../../services/integrations/google-calendar";

const APP_URL = process.env.APP_URL ?? "http://localhost:3000";

export const googleCalendarRouter = Router();

// Returns the Google consent URL. Auth required — the Supabase JWT is embedded
// in `state` so the public callback can resolve the user.
googleCalendarRouter.get(
  "/connect",
  requireAuth,
  ah(async (req, res) => {
    if (!isGoogleConfigured()) {
      res.status(501).json({ error: "google_not_configured" });
      return;
    }
    const token = (req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
    const url = getAuthUrl(token);
    res.json({ url });
  }),
);

// Public: Google redirects here. `state` carries the user's JWT.
googleCalendarRouter.get(
  "/callback",
  ah(async (req, res) => {
    const code = typeof req.query.code === "string" ? req.query.code : "";
    const state = typeof req.query.state === "string" ? req.query.state : "";

    if (!code || !state) {
      res.redirect(`${APP_URL}/settings?error=google_oauth`);
      return;
    }

    const { data, error } = await supabaseAdmin.auth.getUser(state);
    if (error || !data.user) {
      res.redirect(`${APP_URL}/settings?error=google_auth`);
      return;
    }

    try {
      await exchangeCode(data.user.id, code);
      // Kick off an initial import (fire-and-forget).
      void syncWeek(data.user.id).catch(() => undefined);
      res.redirect(`${APP_URL}/settings?connected=google_calendar`);
    } catch (err) {
      console.error("[gcal] callback exchange failed:", err);
      res.redirect(`${APP_URL}/settings?error=google_exchange`);
    }
  }),
);

googleCalendarRouter.post(
  "/sync",
  requireAuth,
  ah(async (req, res) => {
    const week =
      typeof req.body?.week === "string" ? req.body.week : undefined;
    const result = await syncWeek(req.user!.id, week);
    if (result.needsReauth) {
      res.status(200).json({ ok: false, needs_reauth: true });
      return;
    }
    res.json({
      ok: true,
      imported: result.imported,
      exported: result.exported ?? 0,
      removed: result.removed ?? 0,
      failed: result.failed ?? 0,
    });
  }),
);

googleCalendarRouter.delete(
  "/disconnect",
  requireAuth,
  ah(async (req, res) => {
    await deleteConnection(req.user!.id, "google_calendar");
    res.status(204).end();
  }),
);
