import { expect, it } from "vitest";
import { MOCK_ROADMAP } from "@/mocks/fixtures";
import { layoutRoadmap } from "./layout";
import { roadmapProgress } from "./progress";
import { safeCatalogUrl } from "@/features/catalog/catalog-reference";

it("orders stages left to right, groups learning nodes and positions every node uniquely", () => {
  const original = MOCK_ROADMAP.content;
  const graph = layoutRoadmap({ ...original, stages: [...original.stages].reverse() });
  expect(graph.nodes.filter(({ type }) => type === "stage").map(({ id }) => id)).toEqual(
    original.stages.map(({ id }) => id),
  );
  expect(new Set(graph.nodes.map(({ position }) => JSON.stringify(position))).size).toBe(
    graph.nodes.length,
  );
  const find = (id: string) => graph.nodes.find((node) => node.id === id);
  expect(find("N3")?.position.x).toBe(find("S2")?.position.x);
  expect(find("N4")?.position.y).toBeLessThan(find("N3")?.position.y ?? -1);
  expect(graph.edges).toContainEqual(expect.objectContaining({ source: "N1", target: "N3" }));
});

it("keeps orphan nodes selectable and removes dangling dependencies", () => {
  const content = MOCK_ROADMAP.content;
  const graph = layoutRoadmap({
    ...content,
    stages: [],
    edges: [...content.edges, { from: "N404", to: "N1", relation: "prerequisite" }],
  });
  expect(graph.nodes).toHaveLength(content.nodes.length + 1);
  expect(graph.edges).toHaveLength(content.edges.length);
});

it("counts transcript-completed courses and saved nodes, ignoring stale and inapplicable IDs", () => {
  const nodes = MOCK_ROADMAP.content.nodes.map((node) =>
    node.id === "N4" ? { ...node, status: "not_applicable" as const } : node,
  );
  expect(roadmapProgress(nodes, ["N1", "N3", "N4", "N404"])).toEqual({
    complete: new Set(["N1", "N2", "N3"]),
    total: 4,
  });
});

it("only exposes absolute HTTP(S) catalog URLs without credentials", () => {
  expect(safeCatalogUrl("https://example.com/course#intro")).toBe(
    "https://example.com/course#intro",
  );
  for (const input of [
    "javascript:alert(1)",
    "//example.com",
    "data:text/html,hello",
    "https://user:pass@example.com/course",
    "https://examp\nle.com",
    "https:///",
  ]) {
    expect(safeCatalogUrl(input)).toBeUndefined();
  }
});
