import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { Dashboard } from "@/features/dashboard/Dashboard";
import { apiClient } from "@/lib/api/client";
import { id } from "@/lib/i18n/id";
import { MOCK_COURSES, MOCK_PROFILE } from "@/mocks/fixtures";
import { ProfilePage } from "./ProfilePage";
import { Transcript } from "./Transcript";

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("@/features/auth/auth-store", () => ({
  useAuth: () => ({
    status: "authenticated",
    user: { email: "test@example.com", role: "student" },
  }),
}));

beforeEach(() => {
  vi.restoreAllMocks();
  replace.mockReset();
});

it("redirects the student when profile consent is missing", async () => {
  vi.spyOn(apiClient, "getProfile").mockResolvedValue({ ...MOCK_PROFILE, consent: false });
  render(<Dashboard />);
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/onboarding"));
});

it("shows the personalized welcome and actual empty roadmap state", async () => {
  vi.spyOn(apiClient, "getProfile").mockResolvedValue(MOCK_PROFILE);
  vi.spyOn(apiClient, "listRoadmaps").mockResolvedValue({
    items: [],
    page: 1,
    page_size: 5,
    total: 0,
  });
  render(<Dashboard />);
  expect(screen.getByRole("status")).toBeVisible();
  expect(await screen.findByText(id.dashboard.noRoadmap)).toBeVisible();
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
    MOCK_PROFILE.display_name ?? "",
  );
  expect(screen.getByText(id.dashboard.noProgress)).toBeVisible();
});

it("saves academic preferences and advances onboarding to the transcript", async () => {
  vi.spyOn(apiClient, "getProfile").mockResolvedValue({ ...MOCK_PROFILE, consent: false });
  const save = vi.spyOn(apiClient, "putProfile").mockResolvedValue(MOCK_PROFILE);
  vi.spyOn(apiClient, "listCourses").mockResolvedValue([]);
  vi.spyOn(apiClient, "getTranscript").mockResolvedValue([]);
  render(<ProfilePage onboarding />);
  const consent = await screen.findByRole("checkbox", { name: id.profile.consent });
  expect(consent).toBeRequired();
  expect(consent).not.toBeChecked();
  fireEvent.click(consent);
  fireEvent.click(screen.getByRole("button", { name: id.common.save }));
  expect(await screen.findByText(id.profile.noEntries)).toBeVisible();
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({ consent: true, semester: MOCK_PROFILE.semester }),
  );
  expect(screen.getByRole("link", { name: id.profile.dashboard })).toHaveAttribute("href", "/");
});

it("previews rejected CSV rows and imports only after confirmation", async () => {
  const course = MOCK_COURSES[0];
  if (!course) throw new Error("Missing course fixture");
  const valid = [{ course_id: course.id, grade_letter: "A" as const }];
  const invalid = [{ line: 3, raw: "Invalid,Z,1", reason: "Nilai tidak valid" }];
  vi.spyOn(apiClient, "listCourses").mockResolvedValue([course]);
  vi.spyOn(apiClient, "getTranscript").mockResolvedValueOnce([]).mockResolvedValueOnce(valid);
  const upload = vi
    .spyOn(apiClient, "importTranscriptCsv")
    .mockResolvedValueOnce({ dry_run: true, valid, invalid, saved_count: 0 })
    .mockResolvedValueOnce({ dry_run: false, valid, invalid, saved_count: 1 });

  render(<Transcript />);
  const file = new File(["nama_matkul,nilai,semester"], "transcript.csv");
  fireEvent.change(await screen.findByLabelText(id.profile.csvFile), { target: { files: [file] } });
  fireEvent.click(screen.getByRole("button", { name: id.profile.preview }));
  expect(await screen.findByText(/Invalid,Z,1/)).toBeVisible();
  expect(upload).toHaveBeenCalledTimes(1);
  expect(upload).toHaveBeenLastCalledWith(file, true);
  fireEvent.click(screen.getByRole("button", { name: id.profile.import }));
  expect(await screen.findByText(new RegExp(id.profile.imported(1)))).toBeVisible();
  expect(upload).toHaveBeenLastCalledWith(file, false);
});

it("retries the transcript after a failed load", async () => {
  vi.spyOn(apiClient, "listCourses").mockResolvedValue([]);
  vi.spyOn(apiClient, "getTranscript")
    .mockRejectedValueOnce(new Error(id.errors.network))
    .mockResolvedValueOnce([]);
  render(<Transcript />);
  expect(await screen.findByRole("alert")).toHaveTextContent(id.errors.network);
  fireEvent.click(screen.getByRole("button", { name: id.common.retry }));
  expect(await screen.findByText(id.profile.noEntries)).toBeVisible();
});
