import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { apiClient } from "@/lib/api/client";
import { id } from "@/lib/i18n/id";
import { adminApi } from "./admin-api";
import { AdminDashboard } from "./AdminDashboard";

afterEach(() => {
  vi.restoreAllMocks();
});

it("renders unavailable trends and operational errors without filling in statistics", async () => {
  vi.spyOn(apiClient, "listCareerPaths").mockResolvedValue([]);
  const getTrends = vi.spyOn(adminApi, "trends").mockResolvedValue({
    top_career_paths: [{ career_path_code: "SMALL-GROUP", sessions: 3 }],
    satisfaction: { count: 9, average_rating: 4.2 },
  });
  vi.spyOn(adminApi, "ops").mockRejectedValue(new Error(id.errors.network));
  render(<AdminDashboard />);
  expect(await screen.findByText(id.admin.noTrends)).toBeVisible();
  expect(await screen.findByRole("alert")).toHaveTextContent(id.errors.network);
  expect(screen.queryByText("SMALL-GROUP")).not.toBeInTheDocument();
  expect(screen.queryByText("4.2")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText(id.profile.semester), { target: { value: "3" } });
  fireEvent.click(screen.getByRole("button", { name: id.catalog.apply }));
  expect(await screen.findByText(id.admin.noTrends)).toBeVisible();
  expect(getTrends).toHaveBeenLastCalledWith(expect.objectContaining({ semester: "3" }));
});
