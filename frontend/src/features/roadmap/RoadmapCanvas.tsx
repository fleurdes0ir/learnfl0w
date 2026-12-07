"use client";

import { memo } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  type Edge,
  type NodeProps,
  type NodeTypes,
} from "@xyflow/react";
import {
  AwardIcon,
  BookIcon,
  CheckCircleIcon,
  RoadmapIcon,
  SchoolIcon,
} from "@/components/Icons";
import { id } from "@/lib/i18n/id";
import type { FlowNode } from "./layout";

const copy = id.roadmap;
const minimapSize = { width: 124, height: 76 };

function NodeTypeIcon({ kind }: { kind: FlowNode["data"]["entry"]["kind"] }) {
  switch (kind) {
    case "stage":
      return <RoadmapIcon size={13} />;
    case "course":
      return <SchoolIcon size={13} />;
    case "material":
      return <BookIcon size={13} />;
    case "certification":
      return <AwardIcon size={13} />;
  }
}

const RoadmapCard = memo(function RoadmapCard({ id: nodeId, data }: NodeProps<FlowNode>) {
  const { entry, complete, selected, onOpen } = data;
  const item = "item" in entry ? entry.item : undefined;
  const status = complete ? "completed" : item?.status;
  const isDone = status === "completed";

  return (
    <div
      className={`roadmap-node roadmap-node--${entry.kind}${isDone ? " roadmap-node--done" : ""}`}
    >
      <Handle id="left" type="target" position={Position.Left} />
      {item && <Handle id="top" type="target" position={Position.Top} />}
      <button
        type="button"
        data-roadmap-node={nodeId}
        className="nodrag nopan"
        aria-pressed={selected}
        onClick={(event) => onOpen?.(event.currentTarget)}
      >
        <div className="roadmap-node__top">
          <span className="roadmap-node__type">
            <NodeTypeIcon kind={entry.kind} />
            <span>{copy.types[entry.kind]}</span>
          </span>
          {isDone && <CheckCircleIcon size={14} style={{ color: "var(--teal)" }} />}
        </div>
        <strong>{entry.kind === "stage" ? entry.label : entry.item.label}</strong>
        <div className="roadmap-node__meta">
          {entry.kind === "stage" && entry.stage && (
            <span>
              {copy.weeks(entry.stage.estimated_weeks)} · {entry.members.length} {copy.items}
            </span>
          )}
          {status && (
            <span
              className={`pill ${
                isDone
                  ? "pill--success"
                  : status === "in_progress"
                    ? "pill--primary"
                    : "pill--neutral"
              }`}
            >
              {copy.status[status]}
              {item?.grade ? ` · ${copy.grade} ${item.grade}` : ""}
            </span>
          )}
          {item?.cost_type && !status && (
            <span className="pill pill--neutral">{copy.cost[item.cost_type]}</span>
          )}
        </div>
      </button>
      <Handle id="right" type="source" position={Position.Right} />
      {item && <Handle id="bottom" type="source" position={Position.Bottom} />}
    </div>
  );
});

const nodeTypes = {
  stage: RoadmapCard,
  course: RoadmapCard,
  material: RoadmapCard,
  certification: RoadmapCard,
} satisfies NodeTypes;

function minimapNodeColor(node: FlowNode): string {
  if (node.data.complete) return "#14B8A6";
  switch (node.data.entry.kind) {
    case "stage":
      return "#4F46E5";
    case "course":
      return "#6366F1";
    case "material":
      return "#0F766E";
    case "certification":
      return "#B45309";
  }
}

export function RoadmapCanvas({ nodes, edges }: { nodes: FlowNode[]; edges: Edge[] }) {
  return (
    <section className="roadmap-canvas" aria-label={copy.canvas}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.12, maxZoom: 1.05 }}
        minZoom={0.12}
        maxZoom={2}
        nodesDraggable={false}
        nodesConnectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        elementsSelectable={false}
        zoomOnScroll={false}
        panOnDrag
        zoomOnPinch
        onNodeClick={(_event, node) => {
          const button = document.querySelector<HTMLButtonElement>(
            `button[data-roadmap-node="${CSS.escape(node.id)}"]`,
          );
          if (button) {
            node.data.onOpen?.(button);
          }
        }}
        ariaLabelConfig={{
          "controls.ariaLabel": copy.canvas,
          "controls.zoomIn.ariaLabel": copy.zoomIn,
          "controls.zoomOut.ariaLabel": copy.zoomOut,
          "controls.fitView.ariaLabel": copy.fit,
          "minimap.ariaLabel": copy.minimap,
        }}
      >
        <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="#CBD5E1" />
        <Controls showInteractive={false} />
        <MiniMap style={minimapSize} nodeColor={minimapNodeColor} pannable zoomable />
      </ReactFlow>
    </section>
  );
}
