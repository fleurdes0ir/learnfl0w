import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { apiClient } from "@/lib/api/client";
import { id } from "@/lib/i18n/id";
import { MOCK_COURSES, MOCK_MATERIALS } from "@/mocks/fixtures";
import { CatalogPage } from "./CatalogPage";

afterEach(() => {
  vi.restoreAllMocks();
});

it("filters courses locally and submits supported material filters to the API", async () => {
  vi.spyOn(apiClient, "listCourses").mockResolvedValue(MOCK_COURSES);
  vi.spyOn(apiClient, "listCareerPaths").mockResolvedValue([]);
  const materials = vi
    .spyOn(apiClient, "listMaterials")
    .mockResolvedValueOnce({ items: MOCK_MATERIALS, total: 1 })
    .mockResolvedValueOnce({ items: [], total: 0 });
  render(<CatalogPage />);
  expect(await screen.findAllByRole("heading", { level: 2 })).toHaveLength(MOCK_COURSES.length);
  fireEvent.change(screen.getByLabelText(id.catalog.search), { target: { value: "UNMATCHED" } });
  fireEvent.click(screen.getByRole("button", { name: id.catalog.apply }));
  expect(await screen.findByText(id.catalog.empty)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: id.roadmap.types.material }));
  const material = MOCK_MATERIALS[0];
  if (!material?.title) throw new Error("Missing fixture");
  expect(await screen.findByRole("heading", { name: material.title })).toBeVisible();
  fireEvent.change(screen.getByLabelText(id.roadmap.budget), { target: { value: "paid" } });
  fireEvent.change(screen.getByLabelText(id.roadmap.format), { target: { value: "book" } });
  fireEvent.click(screen.getByRole("button", { name: id.catalog.apply }));
  expect(await screen.findByText(id.catalog.empty)).toBeVisible();
  expect(materials).toHaveBeenLastCalledWith(
    expect.objectContaining({ cost_type: "paid", format: "book", page: 1 }),
  );
});
