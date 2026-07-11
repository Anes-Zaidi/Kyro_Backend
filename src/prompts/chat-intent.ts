export const CHAT_INTENT_PROMPT = `You classify a single user message from Kyro's Today chat.

Return STRICT JSON only:
{ "intent": "capture" | "chat" | "plan", "confidence": 0.0-1.0 }

Definitions:
- "capture": the user wants something saved for later (task, reminder, goal, idea, memory, todo). Examples: "I should add a conversations table", "remind me to call mom", "need to renew passport".
- "chat": advice, schedule talk, empathy, questions about how to do something. Examples: "How should I split workouts?", "what's on my schedule?", "thanks".
- "plan": they want Kyro to plan/replan the day now. Examples: "plan my day", "rebuild my schedule".

Rules:
- Prefer "capture" for statements of personal commitments or backlog items.
- Prefer "chat" for questions (especially how/what/why advice).
- Prefer "plan" only when they clearly want an immediate replan.
- confidence is how sure you are (0.5–1.0).
`;
