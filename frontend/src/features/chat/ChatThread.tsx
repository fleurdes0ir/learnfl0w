"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AsyncState } from "@/components/AsyncState";
import { ArrowRightIcon, SendIcon, SparklesIcon, StopIcon } from "@/components/Icons";
import { FeedbackForm } from "@/features/feedback/FeedbackForm";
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
      <span className="chat-bubble__author">
        {role === "assistant" && <SparklesIcon size={13} />}
        <strong>{role === "assistant" ? copy.assistant : copy.you}</strong>
      </span>
      <div className="chat-bubble__body">
        <p>{text}</p>
      </div>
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

  const statusTone =
    turn.conversation.status === "active"
      ? "pill--primary"
      : turn.conversation.status === "completed"
        ? "pill--success"
        : "pill--neutral";

  return (
    <section className="panel chat-thread" aria-label={id.dashboard.consultation}>
      <header className="chat-thread-header">
        <div className="chat-thread-header__title">
          <h1>{id.dashboard.consultation}</h1>
          <div className="chat-thread-header__meta">
            <span className={`pill ${statusTone}`}>{copy.status[turn.conversation.status]}</span>
            <span>{id.aiLabel}</span>
          </div>
        </div>
        <div className="account-actions">
          <span className="pill pill--primary">
            <SparklesIcon size={13} />
            <span>{copy.assistant}</span>
          </span>
          {active && !confirming && (
            <button
              className="btn btn--sm"
              disabled={Boolean(turn.phase)}
              onClick={() => setConfirming(true)}
            >
              {copy.abandon}
            </button>
          )}
        </div>
      </header>

      {confirming && (
        <div className="chat-confirm-bar" role="group" aria-label={copy.confirmAbandon}>
          <p>{copy.confirmAbandon}</p>
          <div className="account-actions">
            <button
              className="btn btn--sm"
              disabled={deleting}
              onClick={() => {
                setConfirming(false);
                setDeleteError(undefined);
              }}
            >
              {id.common.cancel}
            </button>
            <button
              className="btn btn--sm btn--danger"
              disabled={deleting}
              onClick={() => void abandon()}
            >
              {copy.abandon}
            </button>
          </div>
          <AsyncState loading={deleting} error={deleteError}>
            {null}
          </AsyncState>
        </div>
      )}

      {slots.length > 0 && (
        <details className="chat-slots">
          <summary>
            {copy.slots} ({slots.length})
          </summary>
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
          <div className="chat-starters-wrap">
            <div>
              <h3>{copy.emptyThreadTitle}</h3>
              <p>{copy.emptyThreadBody}</p>
            </div>
            <div className="chat-starters">
              {copy.starters.map((starter) => (
                <button
                  className="btn btn--sm"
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
          </div>
        )}
      </div>

      {(turn.phase ||
        turn.notice ||
        turn.error ||
        turn.unsynced ||
        (turn.retryable && !turn.unsynced && active) ||
        turn.conversation.state === "generating") && (
        <div className="chat-status-strip">
          {turn.phase && (
            <p className="chat-status-pill" role="status">
              <span className="spinner" aria-hidden="true" />
              <span>{busyLabel}</span>
            </p>
          )}
          {turn.notice && (
            <p className="chat-status-pill" role="status">
              {turn.notice}
            </p>
          )}
          {turn.error && (
            <p role="alert" className="auth-error">
              {turn.error}
            </p>
          )}
          {turn.unsynced && (
            <button className="btn btn--sm" disabled={Boolean(turn.phase)} onClick={turn.reload}>
              {copy.reload}
            </button>
          )}
          {turn.retryable && !turn.unsynced && active && (
            <button className="btn btn--sm" disabled={locked} onClick={turn.retry}>
              {copy.retrySend}
            </button>
          )}
          {turn.conversation.state === "generating" && (
            <p className="chat-status-pill" role="status">
              <span className="spinner" aria-hidden="true" />
              <span>{copy.generating}</span>
            </p>
          )}
        </div>
      )}

      {(turn.roadmapId || turn.conversation.status === "completed") && (
        <div className="chat-roadmap">
          <p role="status">{copy.ready}</p>
          <Link
            className="btn btn--primary btn--sm"
            href={turn.roadmapId ? `/roadmaps/${encodeURIComponent(turn.roadmapId)}` : "/roadmaps"}
          >
            <span>{copy.viewRoadmap}</span>
            <ArrowRightIcon size={15} />
          </Link>
        </div>
      )}

      {active ? (
        <form className="chat-composer" onSubmit={submit}>
          <label>
            <span className="sr-only">{copy.message}</span>
            <textarea
              ref={composer}
              aria-label={copy.message}
              rows={2}
              maxLength={MESSAGE_LIMIT}
              placeholder={copy.emptyThreadBody}
              value={turn.draft}
              readOnly={locked}
              onChange={(event) => turn.setDraft(event.target.value)}
            />
          </label>
          <div className="chat-actions">
            <span className="chat-composer__hint tabular-nums">
              {turn.draft.length} / {MESSAGE_LIMIT}
            </span>
            <div className="account-actions">
              {turn.phase && turn.phase !== "syncing" && (
                <button className="btn btn--sm" type="button" onClick={turn.stop}>
                  <StopIcon size={14} />
                  <span>{copy.stop}</span>
                </button>
              )}
              <button className="btn btn--primary btn--sm" disabled={locked || !text}>
                <span>{copy.send}</span>
                <SendIcon size={14} />
              </button>
            </div>
          </div>
        </form>
      ) : (
        <p className="chat-readonly-bar">{copy.readOnly}</p>
      )}

      {messages.some(({ role }) => role === "user") && (
        <div className="chat-feedback-wrap">
          <FeedbackForm target="session" targetId={initial.id} />
        </div>
      )}
    </section>
  );
}
