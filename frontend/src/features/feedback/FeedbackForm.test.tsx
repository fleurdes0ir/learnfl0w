import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { apiClient } from "@/lib/api/client";
import { id } from "@/lib/i18n/id";
import { FeedbackForm } from "./FeedbackForm";

afterEach(() => {
  vi.restoreAllMocks();
});

it("submits validated targeted feedback once and displays confirmation", async () => {
  const save = vi.spyOn(apiClient, "createFeedback").mockResolvedValue();
  render(<FeedbackForm target="roadmap" targetId="roadmap-id" />);
  fireEvent.click(screen.getByText(id.feedback.title));
  fireEvent.change(screen.getByLabelText(id.feedback.rating), { target: { value: "5" } });
  fireEvent.change(screen.getByLabelText(id.feedback.comment), { target: { value: " Berguna " } });
  fireEvent.click(screen.getByRole("button", { name: id.feedback.send }));
  expect(await screen.findByText(id.feedback.saved)).toBeVisible();
  expect(save).toHaveBeenCalledOnce();
  expect(save).toHaveBeenCalledWith({
    target_type: "roadmap",
    target_id: "roadmap-id",
    rating: 5,
    comment: "Berguna",
  });
});
