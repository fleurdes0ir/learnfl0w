"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError, apiClient } from "@/lib/api/client";
import type { ConversationDetail } from "@/lib/api/conversation-contract";
import { id } from "@/lib/i18n/id";
import { conversationApi } from "./conversation-api";
import { ChatStreamError } from "./stream";

type Attempt = { content: string; existing: Set<string>; roadmapId?: string };
type Phase = "sending" | "responding" | "syncing";

export function useChatTurn(initial: ConversationDetail, onChange: () => void) {
  const [conversation, setConversation] = useState(initial);
  const [draft, setDraft] = useState("");
  const [partial, setPartial] = useState<{ user: string; assistant: string }>();
  const [phase, setPhase] = useState<Phase>();
  const [tool, setTool] = useState(false);
  const [roadmapId, setRoadmapId] = useState<string>();
  const [streamSlots, setStreamSlots] = useState<Record<string, unknown>>();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [unsynced, setUnsynced] = useState(false);
  const [retryable, setRetryable] = useState(false);
  const attempt = useRef<Attempt | null>(null);
  const request = useRef<AbortController | null>(null);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      request.current?.abort();
    };
  }, []);

  async function reconcile(value: Attempt | null, signal: AbortSignal) {
    const latest = await conversationApi.get(initial.id, signal);
    if (!mounted.current || signal.aborted) return;
    setConversation(latest);
    setStreamSlots(undefined);
    setPartial(undefined);
    setUnsynced(false);
    const stored =
      value &&
      latest.messages.some(
        (message) =>
          message.role === "user" &&
          !value.existing.has(message.id) &&
          message.content === value.content,
      );
    setRetryable(Boolean(value && !stored && latest.status === "active"));
    if (stored && value?.roadmapId) {
      setRoadmapId(value.roadmapId);
      void apiClient.createEvent({ event_type: "session_complete" }).catch(() => undefined);
    }
    if (stored || latest.status !== "active") attempt.current = null;
    onChange();
    return { stored, latest };
  }

  async function run(content?: string) {
    if (request.current || conversation.status !== "active") return;
    let controller = new AbortController();
    request.current = controller;
    setNotice("");
    setError("");
    const pending = attempt.current;
    const retry = content !== undefined && pending?.content === content;
    let confirmed = false;
    let streamedRoadmapId: string | undefined;

    try {
      if (content === undefined || retry) {
        setPhase("syncing");
        const result = await reconcile(pending, controller.signal);
        if (content === undefined || !result || result.stored || result.latest.status !== "active")
          return;
      }

      const current =
        retry && pending
          ? pending
          : {
              content,
              existing: new Set(conversation.messages.map((message) => message.id)),
            };
      attempt.current = current;
      setRetryable(false);
      setDraft("");
      setPartial({ user: content, assistant: "" });
      setPhase("sending");
      try {
        await conversationApi.send(initial.id, content, controller.signal, (event) => {
          if (controller.signal.aborted) return;
          switch (event.type) {
            case "token":
              setPhase("responding");
              setPartial(
                (previous) =>
                  previous && { ...previous, assistant: previous.assistant + event.text },
              );
              break;
            case "tool_status":
              setTool(event.running);
              break;
            case "slots":
              setStreamSlots(event.slots);
              break;
            case "roadmap_ready":
              streamedRoadmapId = event.roadmapId;
              break;
            case "done":
              setPhase("syncing");
              break;
          }
        });
        confirmed = true;
      } catch (failure) {
        if (!mounted.current) return;
        if (controller.signal.aborted) setNotice(id.chat.stopped);
        else if (failure instanceof ChatStreamError || failure instanceof ApiError)
          setError(failure.message);
        else setError(id.chat.interrupted);
      }

      if (!mounted.current) return;
      setTool(false);
      setPhase("syncing");
      controller = new AbortController();
      request.current = controller;
      if (confirmed) current.roadmapId = streamedRoadmapId;
      const result = await reconcile(current, controller.signal);
      if (confirmed && result && !result.stored) setError(id.chat.interrupted);
    } catch {
      if (mounted.current && !controller.signal.aborted) {
        setUnsynced(true);
        setError(id.chat.syncError);
      }
    } finally {
      request.current = null;
      if (mounted.current) setPhase(undefined);
    }
  }

  return {
    conversation,
    draft,
    setDraft,
    partial,
    phase,
    tool,
    slots: streamSlots ?? conversation.slots,
    unsynced,
    retryable,
    roadmapId,
    notice,
    error,
    send: (content: string) => void run(content),
    retry: () => {
      if (attempt.current) void run(attempt.current.content);
    },
    reload: () => void run(),
    stop: () => request.current?.abort(),
  };
}
