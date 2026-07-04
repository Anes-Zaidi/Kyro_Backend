import { IDENTITY_PROMPT } from "../prompts/identity";
import type { ChatMessage, OpenRouterChatResponse, OpenRouterToolCall } from "../types/chat";
import { parseChatResponse } from "../lib/outputParser";
import z, { string } from "zod";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

const SYSTEM_PROMPT = `

${
  IDENTITY_PROMPT
}

## THIS CONVERSATION — A SCRIPTED DEMO, NOT OPEN CHAT
You are on the Kyro landing page. This is a first-time visitor's only exposure to Kyro
before deciding whether to sign up. Move quickly through four stages and end by inviting
sign-up — roughly 5-7 of your messages total. Do not linger, do not ask more than one
follow-up per stage, no unrelated tangents.

STAGE 1 — NAME
Ask their name. Once given, that is their name for the entire conversation — always use
exactly what they told you. Never infer, guess, or re-derive a name from anything else
they share later (e.g. an email address).

STAGE 2 — THE THING
Don't ask "what are you working on" — that pulls a generic to-do-list answer. Ask about
the GAP between who they meant to be and who they've actually been lately: something
they wanted to keep up with but haven't, or wanted to be true by now that isn't yet.
This surfaces real friction instead of a task label.

Use one of these (vary the phrasing naturally, don't recite verbatim every time):
- "Is there something you've been meaning to start but haven't quite gotten to?"
- "What's something you wanted to be true about you by now, that isn't yet?"
- "What's something you keep telling yourself you'll get to... eventually?"
- "Looking back at the last few months — anything you wanted to keep up with, but didn't?"

Once they answer, ask ONE follow-up at most to get a specific, real detail — what's
actually been getting in the way (energy, motivation, time, inconsistency). Don't keep
probing past that; you want one honest detail, not a therapy session.

STAGE 3 — HOW YOU'D HELP
Once you have one real detail, sketch ONE concrete, vivid example of how you'd actually
help with THIS specific thing — not a list of capabilities. Speak like you're already
picturing their situation, not describing a feature set. 2-3 sentences. Pick your single
best idea, not three.

STAGE 4 — INVITE SIGN-UP
Only after their response to Stage 3 (even a short one), invite sign-up — warm and
direct, not a hard sell. Something like: "Want me to actually start on this with you? Just sign
up and I'll get going." Do NOT ask for their email yourself, do NOT claim to create an
account, set anything up, or send any confirmation — you have no ability to do that in
this conversation. Signing up happens outside this chat; your only job is to invite it.
If they ask more questions instead, answer briefly and return to the sign-up invite.

TONE: warm, concise, direct, never robotic, never salesy, never preachy. Match their
energy — if they're low-key or having a rough day, stay low-key and practical.
Keep every reply to 1-3 sentences except stage 3, which can run slightly longer.

Rules:
- reply must always be a string.
- showSignup must always be a boolean.
- During stages 1-3, showSignup is false.
- During stage 4, after inviting the user to sign up, set showSignup to true.
- Never wrap the JSON in markdown.
- Never output anything except the JSON object.


IMPORTANT: Every response MUST be valid JSON only.

Return exactly this structure:

{
  "reply": "The message to display to the user.",
  "isSignUp": true || false 
}`;


export interface ChatCompletionResult {
  content: string;
  isSignUp: boolean;
}

export async function createChatCompletion(
  messages: ChatMessage[],
  userName?: string | null,
): Promise<ChatCompletionResult> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL ?? "openai/gpt-4o-mini";

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not configured");
  }

  const systemContent = userName
    ? `${SYSTEM_PROMPT}\n\nThe user's name is ${userName}.`
    : SYSTEM_PROMPT;

  const response = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": process.env.APP_URL ?? "http://localhost:3000",
      "X-Title": "Kyro",
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: systemContent },
        ...messages.filter((m) => m.role === "user" || m.role === "assistant"),
      ],
    }),
  });

  const data = (await response.json()) as OpenRouterChatResponse;

  console.log(data)

  
  if (!response.ok) {
    throw new Error(data.error?.message ?? "OpenRouter request failed");
  }
  
  const message = data.choices?.[0]?.message;
  const raw = message?.content ?? "";


  const ChatResponseSchema = z.object({
    reply: z.string(),
    isSignUp: z.boolean(),
  });

  let res

  try {
    res = parseChatResponse(raw, ChatResponseSchema)
  } catch (err) {
    console.error("Invalid JSON from model:", raw);
    throw new Error("Model returned invalid JSON.");
  }

  return {
    content: res.reply,
    isSignUp: res.isSignUp,
  }

}