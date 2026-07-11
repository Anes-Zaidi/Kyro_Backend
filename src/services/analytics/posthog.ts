import { PostHog } from "posthog-node";

let client: PostHog | null | undefined;

function getClient(): PostHog | null {
  if (client !== undefined) return client;
  const key = process.env.POSTHOG_API_KEY?.trim();
  if (!key) {
    client = null;
    return null;
  }
  client = new PostHog(key, {
    host: process.env.POSTHOG_HOST?.trim() || "https://us.i.posthog.com",
    flushAt: 1,
    flushInterval: 0,
  });
  return client;
}

/** Fire-and-forget server analytics. Never throws to callers. */
export function trackServerEvent(
  distinctId: string,
  event: string,
  properties?: Record<string, string | number | boolean | null | undefined>,
) {
  try {
    const ph = getClient();
    if (!ph) return;
    const props: Record<string, string | number | boolean> = {};
    if (properties) {
      for (const [k, v] of Object.entries(properties)) {
        if (v === undefined || v === null) continue;
        props[k] = v;
      }
    }
    ph.capture({ distinctId, event, properties: props });
  } catch (err) {
    console.warn("[posthog] capture failed:", err);
  }
}
