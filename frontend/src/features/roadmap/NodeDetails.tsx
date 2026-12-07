"use client";

import { useCallback, useEffect, useRef } from "react";
import { AsyncState } from "@/components/AsyncState";
import { CheckCircleIcon, CloseIcon } from "@/components/Icons";
import { loadReference } from "@/features/catalog/catalog-reference";
import { ReferenceDetails } from "@/features/catalog/ReferenceDetails";
import type { Roadmap, RoadmapNode } from "@/lib/api/types";
import { useResource } from "@/lib/api/use-resource";
import { id } from "@/lib/i18n/id";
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
    <div style={{ display: "grid", gap: "0.375rem" }}>
      <h3 style={{ fontSize: "0.75rem", color: "var(--text-muted)", textTransform: "uppercase" }}>
        {title}
      </h3>
      <ul className="roadmap-node-links">
        {items.map((item) => (
          <li key={item.id}>
            <button type="button" className="btn btn--sm" onClick={() => onSelect(item.id)}>
              {item.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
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
        <div style={{ minWidth: 0 }}>
          <span className="pill pill--primary">
            {copy.types[entry.kind]}
            {stage ? ` · ${stage.title}` : ""}
          </span>
          <h2 ref={heading} tabIndex={-1}>
            {entry.kind === "stage" ? entry.label : entry.item.label}
          </h2>
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label={id.common.close}
          title={id.common.close}
          onClick={onClose}
        >
          <CloseIcon size={18} />
        </button>
      </header>

      {entry.kind === "stage" && (
        <>
          {entry.stage && (
            <p style={{ margin: 0, fontSize: "0.875rem" }}>
              {copy.duration}: <strong>{copy.weeks(entry.stage.estimated_weeks)}</strong>
            </p>
          )}
          <NodeLinks title={copy.items} items={entry.members} onSelect={onSelect} />
        </>
      )}

      {node && (
        <>
          <div className="account-actions">
            {status && (
              <span
                className={`pill ${
                  status === "completed"
                    ? "pill--success"
                    : status === "in_progress"
                      ? "pill--primary"
                      : "pill--neutral"
                }`}
              >
                {copy.status[status]}
                {node.grade ? ` · ${copy.grade} ${node.grade}` : ""}
              </span>
            )}
            {node.cost_type && (
              <span className="pill pill--neutral">
                {copy.budget}: {copy.cost[node.cost_type]}
              </span>
            )}
            {node.ref_id && <span className="pill pill--neutral mono">{node.ref_id}</span>}
          </div>

          {node.reason && (
            <div className="roadmap-reason-box">
              <h3>{copy.reason}</h3>
              <p>{node.reason}</p>
            </div>
          )}

          {manageable && (
            <button
              type="button"
              className={`btn ${complete ? "" : "btn--primary"}`}
              disabled={pending}
              onClick={() => onProgress(node.id, !complete)}
            >
              <CheckCircleIcon size={16} />
              <span>{pending ? id.common.saving : complete ? copy.incomplete : copy.complete}</span>
            </button>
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
          <CatalogDetails key={node.id} node={node} />
        </>
      )}
    </aside>
  );
}
