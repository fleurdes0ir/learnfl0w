"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { FeedbackForm } from "@/features/feedback/FeedbackForm";
import { AsyncState } from "@/components/AsyncState";
import type { ConversationDetail } from "@/lib/api/conversation-contract";
import { id } from "@/lib/i18n/id";
import { conversationApi, MESSAGE_LIMIT } from "./conversation-api";
import { useChatTurn } from "./use-chat-turn";

const copy = id.chat;

function formatSlot(key: string, value: unknown) {
  if (key === "budget_pref") {
    if (value === "free") return id.profile.free;
    if (value === "paid_ok") return id.profile.paid;
  }
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.filter((item) => typeof item === "string").join(", ");
  return "";
}

function Bubble({ role, text }: { role: "user" | "assistant"; text: string }) {
  return (
    <li className={`chat-bubble chat-bubble--${role}`}>
      <strong>{role === "assistant" ? copy.assistant : copy.you}</strong>
      <p>{text}</p>
    </li>
  );
}

export function ChatThread({
  initial,
  onChange,
  onAbandon,
}: {
  initial: ConversationDetail;
  onChange: () => void;
  onAbandon: () => void;
}) {
  const turn = useChatTurn(initial, onChange);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<unknown>();
  const log = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const stickToEnd = useRef(true);
  const active = turn.conversation.status === "active";
  const locked = Boolean(turn.phase || turn.unsynced || deleting || confirming);
  const text = turn.draft.trim();
  const messages = turn.conversation.messages;
  const slots = Object.entries(copy.slotLabels).flatMap(([key, label]) => {
    const value = formatSlot(key, turn.slots[key]);
    return value ? [{ key, label, value }] : [];
  });

  useEffect(() => {
    if (stickToEnd.current && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, turn.partial]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!text || text.length > MESSAGE_LIMIT || locked) return;
    stickToEnd.current = true;
    turn.send(text);
  }

  async function abandon() {
    setDeleting(true);
    setDeleteError(undefined);
    try {
      await conversationApi.abandon(initial.id);
      onAbandon();
    } catch (error) {
      setDeleteError(error);
    } finally {
      setDeleting(false);
    }
  }

  const busyLabel = turn.tool
    ? copy.tool
    : turn.phase === "sending"
      ? copy.sending
      : turn.phase === "responding"
        ? copy.responding
        : copy.syncing;

  return (
    <section className="panel chat-thread" aria-label={id.dashboard.consultation}>
      <header className="chat-thread-header">
        <div>
          <h2>{id.dashboard.consultation}</h2>
          <p>
            {copy.status[turn.conversation.status]} · {id.aiLabel}
          </p>
        </div>
        {active && !confirming && (
          <button
            className="btn"
            disabled={Boolean(turn.phase)}
            onClick={() => setConfirming(true)}
          >
            {copy.abandon}
          </button>
        )}
      </header>
      {confirming && (
        <div className="state-card" role="group" aria-label={copy.confirmAbandon}>
          <p>{copy.confirmAbandon}</p>
          <button className="btn btn--danger" disabled={deleting} onClick={() => void abandon()}>
            {copy.abandon}
          </button>
          <button
            className="btn"
            disabled={deleting}
            onClick={() => {
              setConfirming(false);
              setDeleteError(undefined);
            }}
          >
            {id.common.cancel}
          </button>
          <AsyncState loading={deleting} error={deleteError}>
            {null}
          </AsyncState>
        </div>
      )}
      {slots.length > 0 && (
        <details className="chat-slots">
          <summary>{copy.slots}</summary>
          <dl>
            {slots.map(({ key, label, value }) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      <div
        className="chat-log"
        ref={log}
        tabIndex={0}
        role="region"
        aria-label={copy.messages}
        onScroll={(event) => {
          const element = event.currentTarget;
          stickToEnd.current = element.scrollHeight - element.clientHeight - element.scrollTop < 48;
        }}
      >
        <ol>
          {messages.map((message) =>
            message.role === "user" || message.role === "assistant" ? (
              <Bubble key={message.id} role={message.role} text={message.content} />
            ) : null,
          )}
          {turn.partial && <Bubble role="user" text={turn.partial.user} />}
          {turn.partial?.assistant && <Bubble role="assistant" text={turn.partial.assistant} />}
        </ol>
        {!messages.some(({ role }) => role === "user") && !turn.partial && active && (
          <div className="chat-starters">
            {copy.starters.map((starter) => (
              <button
                className="btn"
                key={starter}
                disabled={locked}
                onClick={() => {
                  turn.setDraft(starter);
                  composer.current?.focus();
                }}
              >
                {starter}
              </button>
            ))}
          </div>
        )}
      </div>
      {turn.phase && <p role="status">{busyLabel}</p>}
      {turn.notice && <p role="status">{turn.notice}</p>}
      {turn.error && (
        <p role="alert" className="auth-error">
          {turn.error}
        </p>
      )}
      {turn.unsynced && (
        <button className="btn" disabled={Boolean(turn.phase)} onClick={turn.reload}>
          {copy.reload}
        </button>
      )}
      {turn.retryable && !turn.unsynced && active && (
        <button className="btn" disabled={locked} onClick={turn.retry}>
          {copy.retrySend}
        </button>
      )}
      {turn.conversation.state === "generating" && <p role="status">{copy.generating}</p>}
      {(turn.roadmapId || turn.conversation.status === "completed") && (
        <div className="chat-roadmap">
          <p role="status">{copy.ready}</p>
          <Link
            className="btn"
            href={turn.roadmapId ? `/roadmaps/${encodeURIComponent(turn.roadmapId)}` : "/roadmaps"}
          >
            {copy.viewRoadmap}
          </Link>
        </div>
      )}
      {active ? (
        <form className="chat-composer" onSubmit={submit}>
          <label>
            {copy.message}
            <textarea
              ref={composer}
              rows={3}
              maxLength={MESSAGE_LIMIT}
              value={turn.draft}
              readOnly={locked}
              onChange={(event) => turn.setDraft(event.target.value)}
            />
          </label>
          <div className="chat-actions">
            <button className="btn btn--primary" disabled={locked || !text}>
              {copy.send}
            </button>
            {turn.phase && turn.phase !== "syncing" && (
              <button className="btn" type="button" onClick={turn.stop}>
                {copy.stop}
              </button>
            )}
          </div>
        </form>
      ) : (
        <p>{copy.readOnly}</p>
      )}
      {messages.some(({ role }) => role === "user") && (
        <FeedbackForm target="session" targetId={initial.id} />
      )}
    </section>
  );
}
