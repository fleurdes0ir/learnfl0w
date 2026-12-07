import type { RoadmapNode } from "@/lib/api/types";

export function roadmapProgress(nodes: RoadmapNode[], savedIds: readonly string[] = []) {
  const saved = new Set(savedIds);
  const tasks = nodes.filter(
    (node) => !(node.type === "course" && node.status === "not_applicable"),
  );
  const complete = new Set(
    tasks
      .filter(
        (node) => saved.has(node.id) || (node.type === "course" && node.status === "completed"),
      )
      .map(({ id }) => id),
  );
  return { complete, total: tasks.length };
}
