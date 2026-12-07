import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { conversationApi } from "@/features/chat/conversation-api";
import { apiClient } from "@/lib/api/client";
import { id } from "@/lib/i18n/id";
import { MOCK_CAREER_PATHS, MOCK_COURSES, MOCK_MATERIALS, MOCK_ROADMAP } from "@/mocks/fixtures";
import type { FlowNode } from "./layout";
import { RoadmapPage } from "./RoadmapPages";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));

vi.mock("@/features/auth/auth-store", () => ({
  useAuth: () => ({ status: "authenticated", user: { role: "student" } }),
}));

vi.mock("./RoadmapCanvas", () => ({
  RoadmapCanvas: ({ nodes }: { nodes: FlowNode[] }) => (
    <section aria-label={id.roadmap.canvas}>
      {nodes.map(({ id, data }) => (
        <button key={id} onClick={(event) => data.onOpen?.(event.currentTarget)}>
          {data.entry.kind === "stage" ? data.entry.label : data.entry.item.label}
        </button>
      ))}
    </section>
  ),
}));

beforeEach(() => {
  vi.spyOn(apiClient, "createEvent").mockResolvedValue();
});
afterEach(() => vi.restoreAllMocks());

it("renders loading, then empty history, and offers consultation", async () => {
  vi.spyOn(apiClient, "listRoadmaps").mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 20,
  });
  vi.spyOn(apiClient, "listCareerPaths").mockResolvedValue(MOCK_CAREER_PATHS);
  vi.spyOn(conversationApi, "list").mockResolvedValue([]);
  render(<RoadmapPage />);
  expect(screen.getByText(id.common.loading)).toBeVisible();
  expect(await screen.findByText(id.roadmap.empty)).toBeVisible();
  expect(screen.getByRole("link", { name: id.dashboard.consultation })).toHaveAttribute(
    "href",
    "/chat",
  );
});

it("retries a failed detail request, selecting a completed course without offering a new task", async () => {
  const load = vi
    .spyOn(apiClient, "getRoadmap")
    .mockRejectedValueOnce(new Error(id.errors.network))
    .mockResolvedValueOnce({ ...MOCK_ROADMAP, source: "template" });
  vi.spyOn(apiClient, "listCourses").mockResolvedValue(MOCK_COURSES);
  render(<RoadmapPage roadmapId={MOCK_ROADMAP.id} />);
  expect(await screen.findByRole("alert")).toHaveTextContent(id.errors.network);
  fireEvent.click(screen.getByRole("button", { name: id.common.retry }));
  expect(await screen.findByText(id.roadmap.template)).toBeVisible();
  const node = screen.getByRole("button", { name: MOCK_ROADMAP.content.nodes[0]?.label });
  fireEvent.click(node);
  const details = screen.getByRole("complementary", { name: id.roadmap.details });
  expect(within(details).getByText(/Nilai A/)).toBeVisible();
  expect(within(details).queryByRole("button", { name: id.roadmap.complete })).toBeNull();
  expect(await within(details).findByText(id.profile.semester)).toBeVisible();
  fireEvent.keyDown(details, { key: "Escape" });
  expect(details).not.toBeInTheDocument();
  expect(node).toHaveFocus();
  expect(load).toHaveBeenCalledTimes(2);
});

it("updates actual progress and links only to the matching catalog record", async () => {
  const material = MOCK_MATERIALS[0];
  if (!material?.url || !material.id) throw new Error("Missing material fixture");
  vi.spyOn(apiClient, "getRoadmap").mockResolvedValue(MOCK_ROADMAP);
  vi.spyOn(apiClient, "listMaterials").mockResolvedValue({
    items: [material],
    total: 1,
    page: 1,
    page_size: 100,
  });
  const save = vi.spyOn(apiClient, "putRoadmapProgress").mockResolvedValue();
  const report = vi.spyOn(apiClient, "createLinkReport").mockResolvedValue();
  const track = vi.spyOn(apiClient, "createEvent").mockResolvedValue();
  render(<RoadmapPage roadmapId={MOCK_ROADMAP.id} />);

  const graph = await screen.findByRole("region", { name: id.roadmap.canvas });
  fireEvent.click(within(graph).getByRole("button", { name: material.title }));
  const details = screen.getByRole("complementary", { name: id.roadmap.details });
  const link = await within(details).findByRole("link", { name: id.roadmap.resource });
  expect(link).toHaveAttribute("href", material.url);
  expect(link).toHaveAttribute("target", "_blank");
  fireEvent.click(link);
  expect(track).toHaveBeenCalledWith({
    event_type: "reference_click",
    payload: { entity_type: "material", code: material.code },
  });
  fireEvent.click(within(details).getByRole("button", { name: id.roadmap.report }));
  expect(await within(details).findByText(id.roadmap.reported)).toBeVisible();
  expect(report).toHaveBeenCalledWith("material", material.id);

  fireEvent.click(within(details).getByRole("button", { name: id.roadmap.complete }));
  expect(await screen.findByText(id.roadmap.saved)).toBeVisible();
  expect(save).toHaveBeenCalledWith(MOCK_ROADMAP.id, "N3", true);
  expect(screen.getByRole("progressbar")).toHaveAttribute("value", "3");
  fireEvent.click(within(details).getByRole("button", { name: id.roadmap.incomplete }));
  await waitFor(() => expect(screen.getByRole("progressbar")).toHaveAttribute("value", "2"));
});
