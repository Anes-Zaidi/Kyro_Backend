import { supabaseAdmin } from "../../lib/supabase";
import type { Enums, Tables, TablesUpdate } from "../../types/database.types";

export type OAuthConnection = Tables<"oauth_connections">;
export type OAuthProvider = Enums<"oauth_provider">;

export async function getConnection(userId: string, provider: OAuthProvider) {
  const { data, error } = await supabaseAdmin
    .from("oauth_connections")
    .select("*")
    .eq("user_id", userId)
    .eq("provider", provider)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function getConnections(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("oauth_connections")
    .select("provider, needs_reauth, last_sync_at, last_sync_error, scope")
    .eq("user_id", userId);

  if (error) throw error;
  return data ?? [];
}

/**
 * Insert/update a provider connection. Token values passed here MUST already be
 * ciphertext — encryption happens in the provider service, never here.
 */
export async function upsertConnection(
  userId: string,
  provider: OAuthProvider,
  patch: Omit<TablesUpdate<"oauth_connections">, "user_id" | "provider">,
) {
  const { data, error } = await supabaseAdmin
    .from("oauth_connections")
    .upsert(
      {
        user_id: userId,
        provider,
        ...patch,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,provider" },
    )
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function updateConnection(
  userId: string,
  provider: OAuthProvider,
  patch: TablesUpdate<"oauth_connections">,
) {
  const { data, error } = await supabaseAdmin
    .from("oauth_connections")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("provider", provider)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function deleteConnection(
  userId: string,
  provider: OAuthProvider,
) {
  const { error } = await supabaseAdmin
    .from("oauth_connections")
    .delete()
    .eq("user_id", userId)
    .eq("provider", provider);

  if (error) throw error;
}
