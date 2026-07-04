import { createClient } from "@supabase/supabase-js";
import type { Database } from "../types/database.types";

const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey =
  process.env.SUPABASE_SECRET_KEY ??
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  "";

if (!supabaseUrl) {
  throw new Error("SUPABASE_URL is not configured");
}

if (!serviceKey) {
  throw new Error(
    "SUPABASE_SECRET_KEY (service role) is not configured",
  );
}

/**
 * Admin client backed by the service-role key. Bypasses RLS, so every DB
 * service is responsible for scoping queries to the authenticated user id.
 */
export const supabaseAdmin = createClient<Database>(supabaseUrl, serviceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});
