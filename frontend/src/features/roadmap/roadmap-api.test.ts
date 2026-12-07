import { expect, it, vi } from "vitest";
import { auth } from "@/features/auth/auth-store";
import { apiClient } from "@/lib/api/client";
import { resetMockState } from "@/mocks/adapter";
import { MOCK_STUDENT_USER } from "@/mocks/fixtures";

it("retrieves and persists roadmap progress in explicit simulation without network calls", async () => {
  vi.stubEnv("NEXT_PUBLIC_USE_MOCKS", "true");
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  resetMockState();
  try {
    await auth.login({ email: MOCK_STUDENT_USER.email, password: "secretpassword" });
    const page = await apiClient.listRoadmaps();
    const id = page.items?.[0]?.id;
    if (!id) throw new Error("Missing roadmap fixture");
    expect((await apiClient.getRoadmap(id)).completed_node_ids).not.toContain("N3");
    await apiClient.putRoadmapProgress(id, "N3", true);
    expect((await apiClient.getRoadmap(id)).completed_node_ids).toContain("N3");
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    await auth.logout();
    resetMockState();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
