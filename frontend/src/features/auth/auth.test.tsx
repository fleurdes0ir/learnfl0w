import { webcrypto } from "node:crypto";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/AppShell";
import { apiClient } from "@/lib/api/client";
import type { TokenPair } from "@/lib/api/types";
import { id } from "@/lib/i18n/id";
import { resetMockState } from "@/mocks/adapter";
import { MOCK_STUDENT_USER } from "@/mocks/fixtures";
import { AccountSettings } from "./AccountSettings";
import { AuthForm } from "./AuthForm";
import { AuthGuard } from "./AuthGuard";
import { auth } from "./auth-store";

const { router } = vi.hoisted(() => ({ router: { replace: vi.fn() } }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/account",
}));

const demoStudent = { email: MOCK_STUDENT_USER.email, password: "secretpassword" };
const credentials = { email: "siswa@example.com", password: "kata-sandi-demo" };
const pair: TokenPair = {
  access_token: "access",
  refresh_token: "refresh",
  token_type: "bearer",
  expires_in: 1800,
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });

function fillForm() {
  fireEvent.change(screen.getByLabelText(id.auth.email), { target: { value: credentials.email } });
  fireEvent.change(screen.getByLabelText(id.auth.password), {
    target: { value: credentials.password },
  });
}

describe("authentication", () => {
  beforeEach(() => {
    router.replace.mockReset();
    resetMockState();
    vi.stubEnv("NEXT_PUBLIC_USE_MOCKS", "true");
    vi.stubGlobal("crypto", webcrypto);
  });

  afterEach(async () => {
    await act(async () => {
      await auth.logout();
    });
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("registers and signs in through the forms, then deletes the mock account", async () => {
    const registration = render(<AuthForm mode="register" />);
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: id.auth.register }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
    registration.unmount();
    await auth.logout();
    await expect(auth.login({ ...credentials, password: "incorrect" })).rejects.toMatchObject({
      status: 401,
    });

    const login = render(<AuthForm mode="login" />);
    router.replace.mockClear();
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: id.auth.login }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
    login.unmount();

    render(
      <AuthGuard>
        <AppShell>
          <AccountSettings />
        </AppShell>
      </AuthGuard>,
    );
    expect(screen.getByText(credentials.email)).toBeVisible();
    expect(screen.queryByRole("link", { name: id.auth.admin })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: id.auth.account })).toHaveAttribute(
      "aria-current",
      "page",
    );
    fireEvent.click(screen.getByRole("button", { name: id.auth.deleteAccount }));
    expect(screen.getByText(id.auth.deleteConfirm)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: id.common.cancel }));
    expect(screen.queryByText(id.auth.deleteConfirm)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: id.auth.deleteAccount }));
    router.replace.mockClear();
    fireEvent.click(screen.getByRole("button", { name: id.auth.deleteAccount }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
    expect(screen.queryByText(credentials.email)).not.toBeInTheDocument();
    await expect(auth.login(credentials)).rejects.toMatchObject({ status: 401 });
  });

  it("rotates mock refresh tokens and revokes the current session at logout", async () => {
    await auth.login(demoStudent);
    // A second mock login invalidates the first token pair.
    await apiClient.login(demoStudent);
    await expect(apiClient.getMe()).rejects.toMatchObject({ status: 401 });
    await auth.login(demoStudent);
    const { runSingleFlightRefresh } = await import("@/lib/api/client");
    const first = await runSingleFlightRefresh();
    const second = await runSingleFlightRefresh();
    expect(first).toMatch(/^mock-access-student/);
    expect(second).not.toBe(first);
    render(
      <AuthGuard>
        <AppShell>
          <p>{MOCK_STUDENT_USER.email}</p>
        </AppShell>
      </AuthGuard>,
    );
    fireEvent.click(screen.getByRole("button", { name: id.auth.logout }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
    await expect(apiClient.getMe()).rejects.toMatchObject({ status: 401 });
  });

  it("protects admin content while anonymous, during authentication, and for students", async () => {
    render(
      <AuthGuard>
        <AppShell>
          <AuthGuard role="admin">
            <p>Khusus admin</p>
          </AuthGuard>
        </AppShell>
      </AuthGuard>,
    );
    expect(screen.queryByText("Khusus admin")).not.toBeInTheDocument();
    expect(router.replace).toHaveBeenCalledWith("/login");
    await act(async () => {
      await auth.login(demoStudent);
    });
    expect(screen.getByRole("heading", { name: id.auth.accessDenied })).toBeVisible();
    expect(screen.queryByText("Khusus admin")).not.toBeInTheDocument();
    await act(async () => {
      await auth.login({ ...demoStudent, email: "admin@example.com" });
    });
    expect(screen.getByText("Khusus admin")).toBeVisible();
    expect(screen.getByRole("link", { name: id.auth.admin })).toHaveAttribute("href", "/admin");
  });

  it("waits for the real contract identity response before displaying protected content", async () => {
    vi.stubEnv("NEXT_PUBLIC_USE_MOCKS", "false");
    let resolveIdentity!: (response: Response) => void;
    const identity = new Promise<Response>((resolve) => {
      resolveIdentity = resolve;
    });
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(json(pair))
      .mockReturnValueOnce(identity)
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetcher);
    let login!: Promise<boolean>;
    act(() => {
      login = auth.login(credentials);
    });
    render(
      <AuthGuard>
        <p>Data akun</p>
      </AuthGuard>,
    );
    expect(screen.getByRole("status")).toHaveTextContent(id.auth.checking);
    expect(screen.queryByText("Data akun")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(fetcher).toHaveBeenNthCalledWith(
        2,
        expect.stringMatching(/\/api\/v1\/auth\/me$/),
        expect.objectContaining({
          headers: { Authorization: "Bearer access" },
        }),
      ),
    );
    await act(async () => {
      resolveIdentity(json(MOCK_STUDENT_USER));
      await login;
    });
    expect(screen.getByText("Data akun")).toBeVisible();
  });

  it("rebuilds the logout request with the rotated refresh token after a 401", async () => {
    vi.stubEnv("NEXT_PUBLIC_USE_MOCKS", "false");
    const rotated = { ...pair, access_token: "new-access", refresh_token: "new-refresh" };
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(json(pair))
      .mockResolvedValueOnce(json(MOCK_STUDENT_USER))
      .mockResolvedValueOnce(json({}, 401))
      .mockResolvedValueOnce(json(rotated))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetcher);
    await auth.login(credentials);
    await auth.logout();
    expect(fetcher).toHaveBeenNthCalledWith(
      5,
      expect.stringMatching(/\/api\/v1\/auth\/logout$/),
      expect.objectContaining({
        headers: { Authorization: "Bearer new-access", "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: "new-refresh" }),
      }),
    );
  });

  it("clears an expired session after a failed real refresh", async () => {
    vi.stubEnv("NEXT_PUBLIC_USE_MOCKS", "false");
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(json(pair))
      .mockResolvedValueOnce(json(MOCK_STUDENT_USER))
      .mockResolvedValueOnce(json({}, 401))
      .mockRejectedValueOnce(new TypeError("network"));
    vi.stubGlobal("fetch", fetcher);
    await auth.login(credentials);
    render(
      <AuthGuard>
        <p>Data akun</p>
      </AuthGuard>,
    );
    await act(async () => {
      await expect(apiClient.getMe()).rejects.toMatchObject({ status: 401 });
    });
    expect(screen.queryByText("Data akun")).not.toBeInTheDocument();
    expect(router.replace).toHaveBeenCalledWith("/login");
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it("shows a deletion error and keeps the account signed in when the real request fails", async () => {
    vi.stubEnv("NEXT_PUBLIC_USE_MOCKS", "false");
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(json(pair))
      .mockResolvedValueOnce(json(MOCK_STUDENT_USER))
      .mockResolvedValueOnce(json({}, 404))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetcher);
    await auth.login(credentials);
    render(
      <AuthGuard>
        <AccountSettings />
      </AuthGuard>,
    );
    fireEvent.click(screen.getByRole("button", { name: id.auth.deleteAccount }));
    fireEvent.click(screen.getByRole("button", { name: id.auth.deleteAccount }));
    expect(await screen.findByRole("alert")).toHaveTextContent(id.auth.deleteFailed);
    expect(screen.getByText(MOCK_STUDENT_USER.email)).toBeVisible();
    expect(fetcher).toHaveBeenNthCalledWith(
      3,
      expect.stringMatching(/\/api\/v1\/auth\/me$/),
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("surfaces a missing real identity route without falling back to a mock", async () => {
    vi.stubEnv("NEXT_PUBLIC_USE_MOCKS", "false");
    const fetcher = vi.fn().mockResolvedValueOnce(json(pair)).mockResolvedValueOnce(json({}, 404));
    vi.stubGlobal("fetch", fetcher);
    render(<AuthForm mode="login" />);
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: id.auth.login }));
    expect(await screen.findByRole("alert")).toHaveTextContent(id.errors.notFound);
    expect(router.replace).not.toHaveBeenCalled();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
