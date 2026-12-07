import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiClient, configureAuthTransport } from "@/lib/api/client";
import { resetMockState } from "@/mocks/adapter";

describe("apiClient", () => {
  const originalEnv = process.env.NEXT_PUBLIC_USE_MOCKS;

  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_USE_MOCKS;
    resetMockState();
    configureAuthTransport({
      getAccessToken: () => null,
      refreshSession: async () => null,
      onAuthFailure: () => {},
    });
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_USE_MOCKS = originalEnv;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("calls real fetch with Authorization header when mock mode is disabled", async () => {
    configureAuthTransport({
      getAccessToken: () => "tok-123",
      refreshSession: async () => null,
      onAuthFailure: () => {},
    });

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: "u1", email: "a@b.com", role: "student" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const me = await apiClient.getMe();
    expect(me.email).toBe("a@b.com");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok-123");
  });

  it("never falls back to mock data when a real API request fails", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          type: "about:blank",
          title: "Service Unavailable",
          status: 503,
          detail: "Database sedang offline",
        }),
        { status: 503, headers: { "Content-Type": "application/problem+json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiClient.getHealth()).rejects.toMatchObject({
      name: "ApiError",
      status: 503,
      problem: { detail: "Database sedang offline" },
    });
  });

  it("throws ApiError on network error without falling back to mocks", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

    await expect(apiClient.getHealth()).rejects.toBeInstanceOf(ApiError);
  });

  it("performs single-flight token refresh on concurrent 401 responses", async () => {
    let token = "expired-token";
    const refreshSession = vi.fn().mockImplementation(async () => {
      token = "fresh-token";
      return token;
    });
    const onAuthFailure = vi.fn();

    configureAuthTransport({
      getAccessToken: () => token,
      refreshSession,
      onAuthFailure,
    });

    const fetchMock = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      if (headers.Authorization === "Bearer fresh-token") {
        return new Response(JSON.stringify({ id: "u1", email: "s@ex.com", role: "student" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ type: "about:blank", title: "Unauthorized", status: 401 }), {
        status: 401,
        headers: { "Content-Type": "application/problem+json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const [u1, u2] = await Promise.all([apiClient.getMe(), apiClient.getMe()]);
    expect(u1.email).toBe("s@ex.com");
    expect(u2.email).toBe("s@ex.com");
    expect(refreshSession).toHaveBeenCalledTimes(1);
    expect(onAuthFailure).not.toHaveBeenCalled();
  });

  it("invokes onAuthFailure when refresh fails after 401", async () => {
    const onAuthFailure = vi.fn();
    configureAuthTransport({
      getAccessToken: () => "expired",
      refreshSession: async () => null,
      onAuthFailure,
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ type: "about:blank", title: "Unauthorized", status: 401 }), {
          status: 401,
        }),
      ),
    );

    await expect(apiClient.getMe()).rejects.toMatchObject({ status: 401 });
    expect(onAuthFailure).toHaveBeenCalledTimes(1);
  });

  it("uses mock adapter without fetch only when NEXT_PUBLIC_USE_MOCKS is true", async () => {
    process.env.NEXT_PUBLIC_USE_MOCKS = "true";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const tokens = await apiClient.login({ email: "mahasiswa@example.com", password: "secretpassword" });
    expect(tokens.access_token).toContain("mock-access-student");
    expect(fetchMock).not.toHaveBeenCalled();

    configureAuthTransport({
      getAccessToken: () => tokens.access_token,
      refreshSession: async () => null,
      onAuthFailure: () => {},
    });

    const profile = await apiClient.getProfile();
    expect(profile.display_name).toBe("Raka Pratama");
  });
});
