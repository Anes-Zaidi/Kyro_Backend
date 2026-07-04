import { Router } from "express";
import { createChatCompletion } from "../services/openrouter";
import type { ChatMessage, ChatRequestBody } from "../types/chat";

export const chatRouter = Router();

function isValidMessage(message: unknown): message is ChatMessage {
  if (!message || typeof message !== "object") return false;

  const candidate = message as ChatMessage;
  return (
    (candidate.role === "user" || candidate.role === "assistant") &&
    typeof candidate.content === "string" &&
    candidate.content.trim().length > 0
  );
}

chatRouter.post("/", async (req, res) => {
  const body = req.body as ChatRequestBody;

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    res.status(400).json({ error: "messages must be a non-empty array" });
    return;
  }

  if (!body.messages.every(isValidMessage)) {
    res.status(400).json({ error: "Each message needs role and content" });
    return;
  }

  try {
    const reply = await createChatCompletion(body.messages, body.userName);

    res.json({
      message: {
        role: "assistant",
        content: reply,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to process message";

    console.error("[chat]", message);
    res.status(500).json({ error: message });
  }
});
