import { apiRequest, authorizedFetch } from "@/lib/api/client";
import {
  CONVERSATIONS_PATH,
  type Conversation,
  type ConversationDetail,
} from "@/lib/api/conversation-contract";
import type { operations } from "@/lib/api/types";
import { id } from "@/lib/i18n/id";
import { readChatStream, type ChatEvent } from "./stream";

export const MESSAGE_LIMIT = 2000;
type MessageInput = operations["postMessage"]["requestBody"]["content"]["application/json"];
const conversationPath = (id: string) => `${CONVERSATIONS_PATH}/${encodeURIComponent(id)}`;

export const conversationApi = {
  list: () =>
    apiRequest<Conversation[]>(CONVERSATIONS_PATH, { query: { include_completed: true } }),
  create: () => apiRequest<Conversation>(CONVERSATIONS_PATH, { method: "POST", body: {} }),
  get: (id: string, signal?: AbortSignal) =>
    apiRequest<ConversationDetail>(conversationPath(id), { signal }),
  abandon: (id: string) => apiRequest<void>(conversationPath(id), { method: "DELETE" }),
  async send(
    sessionId: string,
    content: string,
    signal: AbortSignal,
    onEvent: (event: ChatEvent) => void,
  ) {
    const body: MessageInput = { content };
    const response = await authorizedFetch(`${conversationPath(sessionId)}/messages/stream`, {
      method: "POST",
      headers: { Accept: "text/event-stream" },
      body,
      signal,
    });
    if (!response.body || !response.headers.get("Content-Type")?.includes("text/event-stream")) {
      throw new Error(id.chat.interrupted);
    }
    await readChatStream(response.body, signal, onEvent);
  },
};
