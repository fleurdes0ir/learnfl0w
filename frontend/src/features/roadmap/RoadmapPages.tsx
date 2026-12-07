"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AsyncState } from "@/components/AsyncState";
import { ArrowRightIcon, SparklesIcon } from "@/components/Icons";
import { useAuth } from "@/features/auth/auth-store";
import { conversationApi } from "@/features/chat/conversation-api";
import { FeedbackForm } from "@/features/feedback/FeedbackForm";
import { apiClient } from "@/lib/api/client";
import type { RoadmapDetail } from "@/lib/api/types";
import { useResource } from "@/lib/api/use-resource";
import { id } from "@/lib/i18n/id";
import { DeleteRoadmap } from "./DeleteRoadmap";
import { layoutRoadmap } from "./layout";
import { NodeDetails } from "./NodeDetails";
import { roadmapProgress } from "./progress";
import { RoadmapCanvas } from "./RoadmapCanvas";

const copy = id.roadmap;
const pageSize = 20;
const dateFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" });

function RoadmapHistory() {
  const [page, setPage] = useState(1);
  const load = useCallback(() => apiClient.listRoadmaps(page, pageSize), [page]);
  const history = useResource(load);
  const paths = useResource(apiClient.listCareerPaths);
  const consultations = useResource(conversationApi.list);
  const names = new Map(paths.data?.map(({ code, name }) => [code, name]));
  const generating = consultations.data?.filter((session) => session.state === "generating") ?? [];
  const items = history.data?.items ?? [];

  return (
    <div className="page-stack">
      <div className="page-intro">
        <div>
          <h1>{copy.title}</h1>
          <p>{id.aiLabel}</p>
        </div>
        {items.length > 0 && (
          <Link className="btn btn--primary" href="/chat">
            <SparklesIcon size={16} />
            <span>{id.dashboard.start}</span>
          </Link>
        )}
      </div>

      {generating.map((session) => (
        <section className="panel" key={session.id}>
          <p role="status">{id.chat.generating}</p>
          <Link className="btn btn--sm" href={`/chat/${encodeURIComponent(session.id)}`}>
            {id.dashboard.consultation}
          </Link>
        </section>
      ))}
      {!!consultations.error && <p>{copy.generationError}</p>}

      <AsyncState
        loading={history.loading}
        error={history.error}
        onRetry={history.retry}
        isEmpty={items.length === 0 && page === 1}
        emptyTitle={copy.empty}
        emptyDescription={copy.emptyBody}
        emptyAction={
          <Link className="btn btn--primary" href="/chat">
            {id.dashboard.consultation}
          </Link>
        }
      >
        <ul className="roadmap-list">
          {items.map(
            (roadmap) =>
              roadmap.id && (
                <li className="panel roadmap-history-card" key={roadmap.id}>
                  <div style={{ display: "grid", gap: "0.5rem" }}>
                    <div className="account-actions">
                      {roadmap.career_path_code && (
                        <span className="pill pill--neutral mono">{roadmap.career_path_code}</span>
                      )}
                      {roadmap.source === "template" ? (
                        <span className="pill pill--warning">{copy.template}</span>
                      ) : (
                        <span className="pill pill--primary">
                          <SparklesIcon size={12} />
                          <span>{id.dashboard.aiBadge}</span>
                        </span>
                      )}
                    </div>
                    <h2>
                      <Link href={`/roadmaps/${encodeURIComponent(roadmap.id)}`}>
                        {names.get(roadmap.career_path_code) ??
                          roadmap.career_path_code ??
                          copy.title}
                      </Link>
                    </h2>
                    <p style={{ margin: 0, fontSize: "0.8125rem" }}>
                      {roadmap.version != null && copy.version(roadmap.version)}
                      {roadmap.created_at && ` · ${dateFormat.format(new Date(roadmap.created_at))}`}
                    </p>
                  </div>
                  <div className="dash-card__footer">
                    <Link
                      className="dash-link"
                      href={`/roadmaps/${encodeURIComponent(roadmap.id)}`}
                    >
                      <span>{id.dashboard.openRoadmap}</span>
                      <ArrowRightIcon size={15} />
                    </Link>
                  </div>
                </li>
              ),
          )}
        </ul>
        {(page > 1 || (history.data?.total ?? 0) > page * pageSize) && (
          <div className="account-actions">
            <button
              className="btn"
              disabled={page === 1}
              onClick={() => {
                history.retry();
                setPage(page - 1);
              }}
            >
              {copy.previousPage}
            </button>
            <p>{copy.page(page)}</p>
            <button
              className="btn"
              disabled={(history.data?.total ?? 0) <= page * pageSize}
              onClick={() => {
                history.retry();
                setPage(page + 1);
              }}
            >
              {copy.nextPage}
            </button>
          </div>
        )}
      </AsyncState>
    </div>
  );
}

function RoadmapViewer({ detail }: { detail: RoadmapDetail }) {
  const roadmap = detail.content;
  const paths = useResource(apiClient.listCareerPaths);
  const pathName = paths.data?.find((cp) => cp.code === roadmap.career_path_code)?.name;

  useEffect(() => {
    void apiClient.createEvent({ event_type: "roadmap_view" }).catch(() => undefined);
  }, [detail.id]);

  const [selected, setSelected] = useState<string>();
  const [savedIds, setSavedIds] = useState(detail.completed_node_ids ?? []);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>();
  const [saved, setSaved] = useState(false);
  const origin = useRef<HTMLButtonElement>(null);
  const graph = useMemo(() => layoutRoadmap(roadmap), [roadmap]);
  const { complete, total } = roadmapProgress(roadmap.nodes, savedIds);
  const progressPct = total > 0 ? Math.round((complete.size / total) * 100) : 0;
  const selection = graph.nodes.find(({ id }) => id === selected);
  const nodes = graph.nodes.map((node) => ({
    ...node,
    data: {
      ...node.data,
      complete: complete.has(node.id),
      selected: node.id === selected,
      onOpen: (button: HTMLButtonElement) => {
        origin.current = button;
        setSelected(node.id);
      },
    },
  }));

  async function updateProgress(nodeId: string, completed: boolean) {
    if (pending) return;
    setPending(true);
    setError(undefined);
    setSaved(false);
    try {
      await apiClient.putRoadmapProgress(detail.id, nodeId, completed);
      setSavedIds((previous) =>
        completed ? [...new Set([...previous, nodeId])] : previous.filter((id) => id !== nodeId),
      );
      setSaved(true);
    } catch (failure) {
      setError(failure);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="page-stack">
      <header className="panel roadmap-header">
        <div className="roadmap-header__main">
          <Link href="/roadmaps" className="dash-link">
            ← {copy.title}
          </Link>
          <div className="roadmap-header__title-row">
            <h1>{pathName ?? roadmap.career_path_code}</h1>
            <span className="pill pill--neutral mono">{roadmap.career_path_code}</span>
            {detail.source === "template" ? (
              <span className="pill pill--warning">{copy.template}</span>
            ) : (
              <span className="pill pill--primary">
                <SparklesIcon size={12} />
                <span>{id.dashboard.aiBadge}</span>
              </span>
            )}
          </div>
          <p style={{ margin: 0 }}>{roadmap.summary}</p>
          <p style={{ margin: 0, fontSize: "0.75rem" }}>
            {detail.source === "template" ? copy.templateBody : id.aiLabel}
          </p>
        </div>

        {total > 0 && (
          <div className="roadmap-header__progress">
            <div className="roadmap-header__progress-text tabular-nums">
              <span>{id.dashboard.progress}</span>
              <span className="mono">{progressPct}%</span>
            </div>
            <progress max={total} value={complete.size} aria-label={id.dashboard.progress} />
            <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
              {id.dashboard.nodes(complete.size, total)}
            </span>
          </div>
        )}
      </header>

      <AsyncState loading={false} error={error}>
        {null}
      </AsyncState>
      {saved && (
        <p role="status" className="success-note">
          {copy.saved}
        </p>
      )}

      {roadmap.nodes.length > 0 ? (
        <>
          <div className="roadmap-toolbar">
            <div className="roadmap-legend">
              <span className="roadmap-legend__item">
                <span className="roadmap-legend__dot" style={{ background: "var(--teal-accent)" }} />
                {copy.legendDone}
              </span>
              <span className="roadmap-legend__item">
                <span className="roadmap-legend__dot" style={{ background: "var(--primary)" }} />
                {copy.legendActive}
              </span>
              <span className="roadmap-legend__item">
                <span className="roadmap-legend__dot" style={{ background: "#94a3b8" }} />
                {copy.legendTodo}
              </span>
            </div>
            <span>{copy.keys}</span>
          </div>

          <div className="roadmap-workspace">
            <RoadmapCanvas nodes={nodes} edges={graph.edges} />
            {selection ? (
              <NodeDetails
                entry={selection.data.entry}
                roadmap={roadmap}
                complete={complete.has(selection.id)}
                pending={pending}
                onProgress={(nodeId, done) => void updateProgress(nodeId, done)}
                onSelect={setSelected}
                onClose={() => {
                  setSelected(undefined);
                  origin.current?.focus();
                }}
              />
            ) : (
              <aside className="panel roadmap-details">
                <h2 style={{ fontSize: "0.9375rem" }}>{copy.details}</h2>
                <p style={{ margin: 0, fontSize: "0.875rem" }}>{copy.select}</p>
              </aside>
            )}
          </div>
        </>
      ) : (
        <AsyncState loading={false} isEmpty emptyTitle={copy.emptyGraph} emptyDescription="">
          {null}
        </AsyncState>
      )}

      <FeedbackForm target="roadmap" targetId={detail.id} />
      <DeleteRoadmap roadmapId={detail.id} />
    </div>
  );
}

function RoadmapDetailPage({ roadmapId }: { roadmapId: string }) {
  const load = useCallback(() => apiClient.getRoadmap(roadmapId), [roadmapId]);
  const resource = useResource(load);
  return (
    <AsyncState loading={resource.loading} error={resource.error} onRetry={resource.retry}>
      {resource.data && <RoadmapViewer key={roadmapId} detail={resource.data} />}
    </AsyncState>
  );
}

export function RoadmapPage({ roadmapId }: { roadmapId?: string }) {
  const session = useAuth();
  if (session.status !== "authenticated") return null;
  if (session.user.role !== "student") return <p role="alert">{id.errors.forbidden}</p>;
  return roadmapId ? <RoadmapDetailPage roadmapId={roadmapId} /> : <RoadmapHistory />;
}
