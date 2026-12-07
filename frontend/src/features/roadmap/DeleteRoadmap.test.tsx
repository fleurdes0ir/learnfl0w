import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { apiClient } from "@/lib/api/client";
import { id } from "@/lib/i18n/id";
import { DeleteRoadmap } from "./DeleteRoadmap";

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

it("requires explicit confirmation and displays a delete error before retry", async () => {
  const remove = vi
    .spyOn(apiClient, "deleteRoadmap")
    .mockRejectedValueOnce(new Error(id.errors.network));
  render(<DeleteRoadmap roadmapId="roadmap-id" />);
  const button = () => screen.getByRole("button", { name: id.feedback.deleteRoadmap });
  fireEvent.click(button());
  expect(screen.getByText(id.feedback.confirmRoadmap)).toBeVisible();
  expect(remove).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: id.common.cancel }));
  fireEvent.click(button());
  fireEvent.click(button());
  expect(await screen.findByRole("alert")).toHaveTextContent(id.errors.network);
  expect(remove).toHaveBeenCalledWith("roadmap-id");
  expect(replace).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});
