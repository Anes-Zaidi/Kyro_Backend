import { supabaseAdmin } from "../../lib/supabase";
import type { Enums, Json } from "../../types/database.types";

export type AgentOutputSlot = Enums<"agent_output_slot">;

export async function upsertAgentOutput(
  userId: string,
  localDate: string,
  slot: AgentOutputSlot,
  payload: Json,
) {
  const { data, error } = await supabaseAdmin
    .from("daily_agent_outputs")
    .upsert(
      {
        user_id: userId,
        local_date: localDate,
        slot,
        payload,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,local_date,slot" },
    )
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function getAgentOutput(
  userId: string,
  localDate: string,
  slot: AgentOutputSlot,
) {
  const { data, error } = await supabaseAdmin
    .from("daily_agent_outputs")
    .select("*")
    .eq("user_id", userId)
    .eq("local_date", localDate)
    .eq("slot", slot)
    .maybeSingle();

  if (error) throw error;
  return data;
}
