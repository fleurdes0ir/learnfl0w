import { expect, it, vi } from "vitest";
import { auth } from "@/features/auth/auth-store";
import { apiClient } from "@/lib/api/client";
import type { ManagedInput } from "@/lib/api/catalog-contract";
import { resetMockState } from "@/mocks/adapter";
import { MOCK_ADMIN_USER, MOCK_STUDENT_USER } from "@/mocks/fixtures";
import { adminApi } from "./admin-api";

it("enforces mock admin roles and carries catalog edits into public search and report review", async () => {
  vi.stubEnv("NEXT_PUBLIC_USE_MOCKS", "true");
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  resetMockState();
  const login = (email: string) => auth.login({ email, password: "secretpassword" });
  const document: ManagedInput = {
    code: "MAT-TEST",
    title: "Materi Uji",
    provider: "Penerbit Uji",
    cost_type: "free",
    level: "beginner",
    url: "https://example.com/material",
    format: "article",
    language: "id",
    description: "Deskripsi uji",
    last_verified_at: null,
    duration_minutes: 30,
    topic_tags: [],
    career_path_ids: [],
  };
  try {
    await login(MOCK_STUDENT_USER.email);
    await expect(adminApi.list("material", {})).rejects.toMatchObject({ status: 403 });
    await expect(adminApi.ops()).rejects.toMatchObject({ status: 403 });
    await auth.logout();
    await login(MOCK_ADMIN_USER.email);
    await adminApi.save("material", document);
    const row = (await adminApi.list("material", {})).items?.find(
      (item) => item.code === document.code,
    );
    if (!row?.id) throw new Error("Missing mock row");
    await adminApi.save("material", { ...document, title: "Materi Baru" }, row.id);
    expect(
      (await apiClient.listMaterials({ q: "Baru", format: "article", cost_type: "free" }))
        .items?.[0]?.title,
    ).toBe("Materi Baru");
    expect((await apiClient.listMaterials({ q: "Baru", cost_type: "paid" })).items).toEqual([]);
    await apiClient.createLinkReport("material", row.id);
    expect(await adminApi.reports(1, 20)).toEqual([
      expect.objectContaining({ entity_name: "Materi Baru", status: "open" }),
    ]);
    await adminApi.deactivate("material", row.id);
    expect((await apiClient.listMaterials({ q: "Baru" })).items).toEqual([]);
    expect((await adminApi.list("material", { status: "inactive" })).items?.[0]?.id).toBe(row.id);
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    await auth.logout();
    resetMockState();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  }
});
