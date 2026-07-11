import { z } from "zod";
import { callLlmJson } from "./llm";
import { CHAT_INTENT_PROMPT } from "../../prompts/chat-intent";

const IntentSchema = z.object({
  intent: z.enum(["capture", "chat", "plan"]),
  confidence: z.number().min(0).max(1).optional().default(0.7),
});

export type ChatIntentResult = {
  intent: "capture" | "chat" | "plan";
  confidence: number;
};

export async function resolveChatIntent(
  userId: string,
  text: string,
): Promise<ChatIntentResult> {
  try {
    const result = await callLlmJson(
      [
        { role: "system", content: CHAT_INTENT_PROMPT },
        { role: "user", content: text },
      ],
      IntentSchema,
      { userId, action: "chat_intent", cost: 0 },
    );
    return {
      intent: result.intent,
      confidence: result.confidence ?? 0.7,
    };
  } catch (err) {
    console.warn("[chat-intent] resolve failed, falling back to chat:", err);
    return { intent: "chat", confidence: 0 };
  }
}
