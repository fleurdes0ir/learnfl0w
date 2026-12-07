"use client";

import { useSyncExternalStore } from "react";
import { ApiError, apiClient, configureAuthTransport } from "@/lib/api/client";
import type { LoginRequest, RegisterRequest, TokenPair, User } from "@/lib/api/types";

type Session =
  | { status: "resolving" }
  | { status: "anonymous"; expired: boolean; logoutFailed?: boolean }
  | { status: "authenticated"; user: User };

const initialSession: Session = { status: "resolving" };
let session: Session = { status: "anonymous", expired: false };
let tokens: TokenPair | null = null;
let generation = 0;
let refresh: Promise<string | null> | null = null;
const listeners = new Set<() => void>();

function publish(nextSession: Session) {
  session = nextSession;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAuth() {
  return useSyncExternalStore(
    subscribe,
    () => session,
    () => initialSession,
  );
}

function startSession(nextSession: Session) {
  generation += 1;
  tokens = null;
  refresh = null;
  configureAuthTransport({
    getAccessToken: () => tokens?.access_token ?? null,
    refreshSession,
    onAuthFailure: () => {
      if (session.status !== "anonymous") {
        startSession({ status: "anonymous", expired: session.status === "authenticated" });
      }
    },
  });
  publish(nextSession);
  return generation;
}

function refreshSession(): Promise<string | null> {
  if (refresh) return refresh;
  if (!tokens) return Promise.resolve(null);

  const current = generation;
  refresh = apiClient
    .refresh(tokens.refresh_token)
    .then((pair) => {
      if (current !== generation) return null;
      tokens = pair;
      return pair.access_token;
    })
    .catch(() => {
      if (current === generation) {
        startSession({ status: "anonymous", expired: session.status === "authenticated" });
      }
      return null;
    })
    .finally(() => {
      if (current === generation) refresh = null;
    });
  return refresh;
}

async function authenticate(request: () => Promise<TokenPair>) {
  const current = startSession(initialSession);
  try {
    const pair = await request();
    if (current !== generation) return false;
    tokens = pair;
    const user = await apiClient.getMe();
    if (current !== generation) return false;
    publish({ status: "authenticated", user });
    return true;
  } catch (error) {
    if (current === generation) startSession({ status: "anonymous", expired: false });
    throw error;
  }
}

export const auth = {
  login: (data: LoginRequest) => authenticate(() => apiClient.login(data)),
  register: (data: RegisterRequest) => authenticate(() => apiClient.register(data)),
  async logout() {
    const current = generation;
    let logoutFailed = false;
    try {
      if (refresh) await refresh;
      if (!tokens || current !== generation) return;
      const original = tokens;
      try {
        await apiClient.logout(original.refresh_token);
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401 || current !== generation) {
          throw error;
        }
        if ((tokens !== original || (await refreshSession())) && tokens && current === generation) {
          await apiClient.logout(tokens.refresh_token);
        }
      }
    } catch {
      logoutFailed = true;
    } finally {
      if (current === generation)
        startSession({ status: "anonymous", expired: false, logoutFailed });
    }
  },
  async deleteAccount() {
    const current = generation;
    await apiClient.deleteMe();
    if (current === generation) startSession({ status: "anonymous", expired: false });
  },
};
