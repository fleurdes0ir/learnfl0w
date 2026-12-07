"use client";

import { useCallback, useEffect, useRef } from "react";
import { AsyncState } from "@/components/AsyncState";
import type { Roadmap, RoadmapNode } from "@/lib/api/types";
import { id } from "@/lib/i18n/id";
import { useResource } from "@/lib/api/use-resource";
import { loadReference } from "@/features/catalog/catalog-reference";
import { ReferenceDetails } from "@/features/catalog/ReferenceDetails";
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
