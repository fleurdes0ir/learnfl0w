"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AsyncState } from "@/components/AsyncState";
import { apiClient } from "@/lib/api/client";
import type { Roadmap, RoadmapNode } from "@/lib/api/types";
import { id } from "@/lib/i18n/id";
import { useResource } from "@/lib/api/use-resource";
import { loadReference, safeCatalogUrl, type CatalogReference } from "./catalog-reference";
import type { LayoutItem } from "./layout";

const copy = id.roadmap;

function CatalogDetails({ node }: { node: RoadmapNode }) {
  const load = useCallback(() => loadReference(node), [node]);
  const reference = useResource(load);
  return (
    <AsyncState loading={reference.loading} error={reference.error} onRetry={reference.retry}>
      {reference.data ? <ReferenceDetails reference={reference.data} /> : <p>{copy.noResource}</p>}
    </AsyncState>
  );
}

function ReferenceDetails({ reference }: { reference: CatalogReference }) {
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(false);
  const [reportError, setReportError] = useState<unknown>();
  const [analyticsError, setAnalyticsError] = useState(false);
  const { item, kind } = reference;
  const url = kind === "course" ? undefined : safeCatalogUrl(item.url);

  async function report() {
    if (kind === "course" || !item.id) return;
    setReporting(true);
    setReportError(undefined);
    try {
      await apiClient.createLinkReport(kind, item.id);
      setReported(true);
    } catch (error) {
      setReportError(error);
    } finally {
      setReporting(false);
    }
  }

  function track() {
    setAnalyticsError(false);
    void apiClient
      .createEvent({
        event_type: "reference_click",
        payload: { entity_type: kind, code: item.code },
      })
      .catch(() => setAnalyticsError(true));
  }

  return (
    <>
      <dl className="roadmap-metadata">
        {kind === "course" ? (
          <div>
            <dt>{id.profile.semester}</dt>
            <dd>{item.semester}</dd>
          </div>
        ) : (
          <>
            {item.provider && (
              <div>
                <dt>{copy.provider}</dt>
                <dd>{item.provider}</dd>
              </div>
            )}
            {item.language && (
              <div>
                <dt>{copy.language}</dt>
                <dd>{item.language}</dd>
              </div>
            )}
            {item.level && (
              <div>
                <dt>{copy.level}</dt>
                <dd>{copy.levels[item.level]}</dd>
              </div>
            )}
            {item.cost_type && (
              <div>
                <dt>{copy.budget}</dt>
                <dd>{copy.cost[item.cost_type]}</dd>
              </div>
            )}
            {kind === "material" && item.format && (
              <div>
                <dt>{copy.format}</dt>
                <dd>{copy.formats[item.format]}</dd>
              </div>
            )}
            {kind === "material" && item.duration_minutes != null && (
              <div>
                <dt>{copy.duration}</dt>
                <dd>{copy.minutes(item.duration_minutes)}</dd>
              </div>
            )}
          </>
        )}
      </dl>
      {item.description && (
        <>
          <h3>{copy.objective}</h3>
          <p>{item.description}</p>
        </>
      )}
      {kind !== "course" && (
        <>
          {url ? (
            <a className="btn" href={url} target="_blank" rel="noopener noreferrer" onClick={track}>
              {copy.resource}
            </a>
          ) : (
            <p>{copy.unsafeResource}</p>
          )}
          {item.id && !reported && (
            <button className="btn" disabled={reporting} onClick={() => void report()}>
              {reporting ? id.common.saving : copy.report}
            </button>
          )}
          <AsyncState loading={false} error={reportError}>
            {null}
          </AsyncState>
          {reported && <p role="status">{copy.reported}</p>}
          {analyticsError && <p role="status">{copy.analyticsError}</p>}
        </>
      )}
    </>
  );
}

function NodeLinks({
  title,
  items,
  onSelect,
}: {
  title: string;
  items: RoadmapNode[];
  onSelect: (id: string) => void;
}) {
  if (!items.length) return null;
  return (
    <>
      <h3>{title}</h3>
      <ul className="roadmap-node-links">
        {items.map((item) => (
          <li key={item.id}>
            <button className="btn" onClick={() => onSelect(item.id)}>
              {item.label}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

export function NodeDetails({
  entry,
  roadmap,
  complete,
  pending,
  onProgress,
  onSelect,
  onClose,
}: {
  entry: LayoutItem;
  roadmap: Roadmap;
  complete: boolean;
  pending: boolean;
  onProgress: (nodeId: string, complete: boolean) => void;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [entry]);

  const node = "item" in entry ? entry.item : undefined;
  const status = complete ? "completed" : node?.status;
  const stage = node && roadmap.stages.find(({ id }) => id === node.stage_id);
  const prerequisites = new Set(
    roadmap.edges
      .filter((edge) => edge.to === node?.id && edge.relation === "prerequisite")
      .map((edge) => edge.from),
  );
  const recommendations = new Set(
    roadmap.edges
      .filter((edge) => edge.from === node?.id && edge.relation === "recommended_next")
      .map((edge) => edge.to),
  );
  const manageable =
    node &&
    (node.type !== "course" || (node.status !== "completed" && node.status !== "not_applicable"));

  return (
    <aside
      className="panel roadmap-details"
      aria-label={copy.details}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <header className="roadmap-detail-header">
        <div>
          <small>
            {copy.types[entry.kind]}
            {stage ? ` · ${stage.title}` : ""}
          </small>
          <h2 ref={heading} tabIndex={-1}>
            {entry.kind === "stage" ? entry.label : entry.item.label}
          </h2>
        </div>
        <button className="btn" onClick={onClose}>
          {id.common.close}
        </button>
      </header>
      {entry.kind === "stage" && (
        <>
          {entry.stage && (
            <p>
              {copy.duration} · {copy.weeks(entry.stage.estimated_weeks)}
            </p>
          )}
          <NodeLinks title={copy.items} items={entry.members} onSelect={onSelect} />
        </>
      )}
      {node && (
        <>
          {status && (
            <p>
              <strong>{copy.status[status]}</strong>
              {node.grade ? ` · ${copy.grade} ${node.grade}` : ""}
            </p>
          )}
          {node.cost_type && (
            <p>
              {copy.budget} · {copy.cost[node.cost_type]}
            </p>
          )}
          {node.reason && (
            <>
              <h3>{copy.reason}</h3>
              <p>{node.reason}</p>
            </>
          )}
          <NodeLinks
            title={copy.prerequisites}
            items={roadmap.nodes.filter(({ id }) => prerequisites.has(id))}
            onSelect={onSelect}
          />
          <NodeLinks
            title={copy.recommendations}
            items={roadmap.nodes.filter(({ id }) => recommendations.has(id))}
            onSelect={onSelect}
          />
          {manageable && (
            <button
              className="btn btn--primary"
              disabled={pending}
              onClick={() => onProgress(node.id, !complete)}
            >
              {pending ? id.common.saving : complete ? copy.incomplete : copy.complete}
            </button>
          )}
          <CatalogDetails key={node.id} node={node} />
        </>
      )}
    </aside>
  );
}
