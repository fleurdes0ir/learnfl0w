import type { Message, Session } from "@/lib/api/types";

export const CONVERSATIONS_PATH = "/api/v1/conversations";

export type Conversation = Omit<Session, "slots"> & {
  state: "collecting" | "summarizing" | "choosing_path" | "generating" | "done";
  slots: Record<string, unknown>;
  message_count: number;
};

export type ConversationDetail = Conversation & {
  messages: (Omit<Message, "role"> & {
    role: Message["role"] | "tool" | "system";
  })[];
};
