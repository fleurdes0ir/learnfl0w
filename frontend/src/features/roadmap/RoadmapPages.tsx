"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FeedbackForm } from "@/features/feedback/FeedbackForm";
import { DeleteRoadmap } from "./DeleteRoadmap";
import { AsyncState } from "@/components/AsyncState";
import { useAuth } from "@/features/auth/auth-store";
import { conversationApi } from "@/features/chat/conversation-api";
import { apiClient } from "@/lib/api/client";
import type { RoadmapDetail } from "@/lib/api/types";
import { id } from "@/lib/i18n/id";
import { useResource } from "@/lib/api/use-resource";
import { layoutRoadmap } from "./layout";
import { roadmapProgress } from "./progress";
import { NodeDetails } from "./NodeDetails";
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
      <h1>{copy.title}</h1>
      {generating.map((session) => (
        <section className="panel" key={session.id}>
          <p role="status">{id.chat.generating}</p>
          <Link className="btn" href={`/chat/${encodeURIComponent(session.id)}`}>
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
                <li className="panel" key={roadmap.id}>
                  <h2>
                    <Link href={`/roadmaps/${encodeURIComponent(roadmap.id)}`}>
                      {names.get(roadmap.career_path_code) ??
                        roadmap.career_path_code ??
                        copy.title}
                    </Link>
                  </h2>
                  <p>
                    {roadmap.version != null && copy.version(roadmap.version)}
                    {roadmap.source === "template" && ` · ${copy.template}`}
                    {roadmap.created_at && ` · ${dateFormat.format(new Date(roadmap.created_at))}`}
                  </p>
                  {roadmap.source === "ai" && <small>{id.aiLabel}</small>}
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
  const selection = graph.nodes.find(({ id }) => id === selected);
  const nodes = graph.nodes.map((node) => ({
    ...node,
    data: {
      ...node.data,
      complete: complete.has(node.id),
      selected: node.id === selected,
      onOpen: (button?: HTMLButtonElement | null) => {
        origin.current = button ?? null;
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
        <div>
          <Link href="/roadmaps">{copy.title}</Link>
          <h1>{roadmap.career_path_code}</h1>
          <p>{roadmap.summary}</p>
          {detail.source === "template" ? (
            <p>
              <strong>{copy.template}</strong> · {copy.templateBody}
            </p>
          ) : (
            <p>{id.aiLabel}</p>
          )}
        </div>
        {total > 0 && (
          <div>
            <progress max={total} value={complete.size} aria-label={id.dashboard.progress} />
            <p>{id.dashboard.nodes(complete.size, total)}</p>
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
          <p>{copy.keys}</p>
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
              <aside className="panel">
                <p>{copy.select}</p>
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
