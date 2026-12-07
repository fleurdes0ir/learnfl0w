import { MarkerType, type Edge, type Node } from "@xyflow/react";
import type { Roadmap, RoadmapNode, RoadmapStage } from "@/lib/api/types";
import { id } from "@/lib/i18n/id";

export type LayoutItem =
  | { kind: "stage"; stage?: RoadmapStage; label: string; members: RoadmapNode[] }
  | { kind: RoadmapNode["type"]; item: RoadmapNode };

export type FlowNode = Node<{
  entry: LayoutItem;
  complete?: boolean;
  selected?: boolean;
  onOpen?: (element?: HTMLButtonElement | null) => void;
}>;
const nodeWidth = 232;
const columnGap = 76;
const rowHeight = 172;
const stageHeight = 94;
const kinds: RoadmapNode["type"][] = ["course", "material", "certification"];

export function layoutRoadmap(roadmap: Roadmap): { nodes: FlowNode[]; edges: Edge[] } {
  const stages = [...roadmap.stages].sort((a, b) => a.order - b.order);
  const stageIds = new Set(stages.map(({ id }) => id));
  const grouped = new Map<string, RoadmapNode[]>();
  const orphanKey = "__unassigned";
  const types = new Map(kinds.map((kind, index) => [kind, index]));

  for (const node of roadmap.nodes) {
    const key = stageIds.has(node.stage_id) ? node.stage_id : orphanKey;
    const group = grouped.get(key) ?? [];
    group.push(node);
    grouped.set(key, group);
  }

  const columns = stages.map((stage) => ({ key: stage.id, stage, label: stage.title }));
  const groups: { key: string; stage?: RoadmapStage; label: string }[] = grouped.has(orphanKey)
    ? [...columns, { key: orphanKey, label: id.roadmap.unassigned }]
    : columns;
  const nodes: FlowNode[] = [];
  const edges: Edge[] = [];
  const columnByNode = new Map<string, number>();

  groups.forEach(({ key, stage, label }, column) => {
    const x = column * (nodeWidth + columnGap);
    const members = (grouped.get(key) ?? []).sort(
      (a, b) => (types.get(a.type) ?? 0) - (types.get(b.type) ?? 0),
    );
    nodes.push({
      id: key,
      type: "stage",
      position: { x, y: 0 },
      width: nodeWidth,
      data: { entry: { kind: "stage", stage, label, members } },
    });
    if (column > 0 && stage) {
      const previous = columns[column - 1];
      if (previous) edges.push({ id: `stage-${key}`, source: previous.key, target: key });
    }
    members.forEach((item, row) => {
      columnByNode.set(item.id, column);
      nodes.push({
        id: item.id,
        type: item.type,
        position: { x, y: stageHeight + row * rowHeight },
        width: nodeWidth,
        data: { entry: { kind: item.type, item } },
      });
    });
  });

  for (const [index, dependency] of roadmap.edges.entries()) {
    const source = columnByNode.get(dependency.from);
    const target = columnByNode.get(dependency.to);
    if (source === undefined || target === undefined || dependency.from === dependency.to) continue;
    const sameColumn = source === target;
    edges.push({
      id: `dependency-${index}`,
      source: dependency.from,
      target: dependency.to,
      sourceHandle: sameColumn ? "bottom" : "right",
      targetHandle: sameColumn ? "top" : "left",
      type: "smoothstep",
      markerEnd: MarkerType.ArrowClosed,
      className:
        dependency.relation === "prerequisite" ? "roadmap-prerequisite" : "roadmap-recommended",
    });
  }
  return { nodes, edges };
}
