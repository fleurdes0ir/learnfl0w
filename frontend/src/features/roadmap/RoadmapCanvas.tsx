"use client";

import { memo } from "react";
import {
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  type Edge,
  type NodeProps,
  type NodeTypes,
} from "@xyflow/react";
import { id } from "@/lib/i18n/id";
import type { FlowNode } from "./layout";

const copy = id.roadmap;
const minimapSize = { width: 112, height: 72 };

const RoadmapCard = memo(function RoadmapCard({ data }: NodeProps<FlowNode>) {
  const { entry, complete, selected, onOpen } = data;
  const item = "item" in entry ? entry.item : undefined;
  const status = complete ? "completed" : item?.status;
  return (
    <div
      className={`roadmap-node roadmap-node--${entry.kind}${status === "completed" ? " roadmap-node--completed" : ""}`}
    >
      <Handle id="left" type="target" position={Position.Left} />
      {item && <Handle id="top" type="target" position={Position.Top} />}
      <button
        type="button"
        className="nodrag nopan"
        aria-pressed={selected}
        onClick={(event) => {
          event.stopPropagation();
          onOpen?.(event.currentTarget);
        }}
      >
        <small>{copy.types[entry.kind]}</small>
        <strong>{entry.kind === "stage" ? entry.label : entry.item.label}</strong>
        {entry.kind === "stage" && entry.stage && (
          <small>{copy.weeks(entry.stage.estimated_weeks)}</small>
        )}
        {status && (
          <small>
            {copy.status[status]}
            {item?.grade ? ` · ${copy.grade} ${item.grade}` : ""}
          </small>
        )}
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

export function RoadmapCanvas({ nodes, edges }: { nodes: FlowNode[]; edges: Edge[] }) {
  return (
    <section className="roadmap-canvas" aria-label={copy.canvas}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.16, maxZoom: 1 }}
        minZoom={0.08}
        maxZoom={2}
        nodesDraggable={false}
        nodesConnectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        elementsSelectable={false}
        zoomOnScroll={false}
        panOnDrag
        zoomOnPinch
        onNodeClick={(_event, node) => node.data.onOpen?.(null)}
        ariaLabelConfig={{
          "controls.ariaLabel": copy.canvas,
          "controls.zoomIn.ariaLabel": copy.zoomIn,
          "controls.zoomOut.ariaLabel": copy.zoomOut,
          "controls.fitView.ariaLabel": copy.fit,
          "minimap.ariaLabel": copy.minimap,
        }}
      >
        <Background />
        <Controls showInteractive={false} />
        <MiniMap style={minimapSize} pannable zoomable />
      </ReactFlow>
    </section>
  );
}
