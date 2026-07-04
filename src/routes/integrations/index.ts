import { Router } from "express";
import { requireAuth } from "../../middleware/auth";
import { ah } from "../../lib/asyncHandler";
import { googleCalendarRouter } from "./google-calendar";
import { getConnections } from "../../services/db/oauth";
import { isGoogleConfigured } from "../../services/integrations/google-calendar";
import {
  getProvider,
  isProviderRegistered,
  ProviderNotImplementedError,
} from "../../services/integrations/base";

export const integrationsRouter = Router();

// Google Calendar has a public callback, so it manages its own auth per-route.
integrationsRouter.use("/google", googleCalendarRouter);

// Aggregate connection status for every provider the UI knows about.
integrationsRouter.get(
  "/status",
  requireAuth,
  ah(async (req, res) => {
    const connections = await getConnections(req.user!.id);
    const byProvider = new Map(connections.map((c) => [c.provider, c]));

    const known = ["google_calendar", "notion", "todoist", "trello"] as const;
    const providers = known.map((provider) => {
      const conn = byProvider.get(provider);
      return {
        provider,
        connected: Boolean(conn),
        needs_reauth: conn?.needs_reauth ?? false,
        last_sync_at: conn?.last_sync_at ?? null,
        last_sync_error: conn?.last_sync_error ?? null,
        available:
          provider === "google_calendar" ? isGoogleConfigured() : false,
      };
    });

    res.json({ providers });
  }),
);

// Generic sync entry point. Registered providers run syncAll; everything else
// returns 501 so the route contract is stable before a provider ships.
integrationsRouter.post(
  "/sync/:provider",
  requireAuth,
  ah(async (req, res) => {
    const name = String(req.params.provider);
    if (!isProviderRegistered(name)) {
      res.status(501).json({ error: "not_implemented", provider: name });
      return;
    }
    try {
      const provider = getProvider(name);
      const result = await provider.syncAll(req.user!.id);
      res.json({ ok: true, result });
    } catch (err) {
      if (err instanceof ProviderNotImplementedError) {
        res.status(501).json({ error: "not_implemented", provider: name });
        return;
      }
      throw err;
    }
  }),
);
