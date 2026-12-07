"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { AsyncState } from "@/components/AsyncState";
import { PlusIcon, SparklesIcon } from "@/components/Icons";
import { useAuth } from "@/features/auth/auth-store";
import { isProfileComplete, loadProfile } from "@/features/profile/profile-api";
import { apiClient } from "@/lib/api/client";
import { useResource } from "@/lib/api/use-resource";
import { id } from "@/lib/i18n/id";
import { ChatThread } from "./ChatThread";
import { conversationApi } from "./conversation-api";

const copy = id.chat;
const dateFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" });

function ThreadLoader({
  sessionId,
  onChange,
  onAbandon,
}: {
  sessionId: string;
  onChange: () => void;
  onAbandon: () => void;
}) {
  const load = useCallback(() => conversationApi.get(sessionId), [sessionId]);
  const resource = useResource(load);
  return (
    <AsyncState loading={resource.loading} error={resource.error} onRetry={resource.retry}>
      {resource.data && (
        <ChatThread initial={resource.data} onChange={onChange} onAbandon={onAbandon} />
      )}
    </AsyncState>
  );
}

function ChatWorkspace({ sessionId }: { sessionId?: string }) {
  const router = useRouter();
  const history = useResource(conversationApi.list);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<unknown>();

  async function create() {
    setCreating(true);
    setError(undefined);
    try {
      const created = await conversationApi.create();
      void apiClient.createEvent({ event_type: "session_start" }).catch(() => undefined);
      history.retry();
      router.push(`/chat/${encodeURIComponent(created.id)}`);
    } catch (failure) {
      setError(failure);
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="chat-workspace">
      <aside className="panel chat-history" aria-label={copy.history}>
        <button className="btn btn--primary" disabled={creating} onClick={() => void create()}>
          <PlusIcon size={16} />
          <span>{creating ? copy.creating : copy.new}</span>
        </button>
        <div className="chat-history__head">
          <h2>{copy.history}</h2>
        </div>
        <AsyncState loading={false} error={error}>
          {null}
        </AsyncState>
        <AsyncState
          loading={history.loading}
          error={history.error}
          onRetry={history.retry}
          isEmpty={history.data?.length === 0}
          emptyTitle={copy.emptyHistory}
          emptyDescription=""
        >
          <nav aria-label={copy.history}>
            <ul>
              {history.data?.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/chat/${encodeURIComponent(item.id)}`}
                    aria-current={sessionId === item.id ? "page" : undefined}
                  >
                    <span>{copy.session(dateFormat.format(new Date(item.started_at)))}</span>
                    <small>{copy.status[item.status]}</small>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </AsyncState>
      </aside>
      {sessionId ? (
        <ThreadLoader
          key={sessionId}
          sessionId={sessionId}
          onChange={history.retry}
          onAbandon={() => {
            history.retry();
            router.replace("/chat");
          }}
        />
      ) : (
        <section className="panel chat-empty-pane">
          <div className="chat-empty-pane__icon" aria-hidden="true">
            <SparklesIcon size={22} />
          </div>
          <h1>{id.dashboard.consultation}</h1>
          <p>{copy.pick}</p>
          <button className="btn btn--primary" disabled={creating} onClick={() => void create()}>
            <PlusIcon size={16} />
            <span>{creating ? copy.creating : copy.new}</span>
          </button>
        </section>
      )}
    </div>
  );
}

function StudentChat({ sessionId }: { sessionId?: string }) {
  const profile = useResource(loadProfile);
  return (
    <div className="page-stack">
      <AsyncState loading={profile.loading} error={profile.error} onRetry={profile.retry}>
        {isProfileComplete(profile.data) ? (
          <ChatWorkspace sessionId={sessionId} />
        ) : (
          <section className="panel">
            <h1>{id.dashboard.consultation}</h1>
            <p>{copy.consent}</p>
            <Link className="btn btn--primary" href="/onboarding">
              {id.profile.onboarding}
            </Link>
          </section>
        )}
      </AsyncState>
    </div>
  );
}

export function ChatPage({ sessionId }: { sessionId?: string }) {
  const session = useAuth();
  if (session.status !== "authenticated") return null;
  if (session.user.role !== "student") return <p role="alert">{id.errors.forbidden}</p>;
  return <StudentChat sessionId={sessionId} />;
}
