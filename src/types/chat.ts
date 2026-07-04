export type ChatRole = "user" | "assistant" | "system";

export type ChatMessage = {
  role: ChatRole;
  content: string;
};

export type ChatRequestBody = {
  messages: ChatMessage[];
  userName?: string | null;
};

export type ChatResponseBody = {
  message: {
    role: "assistant";
    content: string;
  };
};


export interface OpenRouterToolCall {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string; // JSON string, even for empty-arg tools like ours
  };
}

export interface OpenRouterChatResponse {
  choices?: {
    message?: {
      role?: string;
      content?: string;
      tool_calls?: OpenRouterToolCall[]; 
    };
  }[];
  error?: {
    message?: string;
  };
}