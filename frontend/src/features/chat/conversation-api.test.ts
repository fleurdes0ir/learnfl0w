import { afterEach, expect, it, vi } from "vitest";
import { auth } from "@/features/auth/auth-store";
import { MOCK_ROADMAP, MOCK_STUDENT_USER } from "@/mocks/fixtures";
import { resetMockState } from "@/mocks/adapter";
import { conversationApi } from "./conversation-api";
import type { ChatEvent } from "./stream";

const credentials = { email: MOCK_STUDENT_USER.email, password: "secretpassword" };
const pair = {
  access_token: "first",
  refresh_token: "refresh",
  token_type: "bearer",
  expires_in: 1800,
};

function json(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), { status });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  resetMockState();
});

it("creates, lists and retrieves using mounted real endpoints and refreshes authenticated POST", async () => {
  vi.stubEnv("NEXT_PUBLIC_USE_MOCKS", "false");
  const session = {
    id: "session",
    status: "active",
    state: "collecting",
    slots: {},
    message_count: 0,
  };
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(json(pair))
    .mockResolvedValueOnce(json(MOCK_STUDENT_USER))
    .mockResolvedValueOnce(json(session, 201))
    .mockResolvedValueOnce(json([session]))
    .mockResolvedValueOnce(json({ ...session, messages: [] }))
    .mockResolvedValueOnce(json({}, 401))
    .mockResolvedValueOnce(json({ ...pair, access_token: "rotated" }))
    .mockResolvedValueOnce(
      new Response('data: {"type":"done","data":null}\n\n', {
        headers: { "Content-Type": "text/event-stream" },
      }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetch);
  await auth.login(credentials);
  expect(await conversationApi.create()).toEqual(session);
  expect(await conversationApi.list()).toEqual([session]);
  expect((await conversationApi.get("session")).messages).toEqual([]);
  const events = vi.fn();
  const signal = new AbortController().signal;
  await conversationApi.send("session", "Halo", signal, events);
  expect(events).toHaveBeenCalledWith({ type: "done" });
  await conversationApi.abandon("session");
  await auth.logout();

  expect(fetch).toHaveBeenNthCalledWith(
    3,
    expect.stringMatching(/\/conversations$/),
    expect.objectContaining({ method: "POST", body: "{}" }),
  );
  expect(fetch).toHaveBeenNthCalledWith(
    4,
    expect.stringMatching(/\/conversations\?include_completed=true$/),
    expect.anything(),
  );
  const post = { method: "POST", body: JSON.stringify({ content: "Halo" }), signal };
  expect(fetch).toHaveBeenNthCalledWith(
    6,
    expect.stringMatching(/\/conversations\/session\/messages\/stream$/),
    expect.objectContaining({
      ...post,
      headers: expect.objectContaining({ Authorization: "Bearer first" }),
    }),
  );
  expect(fetch).toHaveBeenNthCalledWith(
    8,
    expect.any(String),
    expect.objectContaining({
      ...post,
      headers: expect.objectContaining({
        Authorization: "Bearer rotated",
        Accept: "text/event-stream",
      }),
    }),
  );
  expect(fetch).toHaveBeenNthCalledWith(
    9,
    expect.stringMatching(/\/conversations\/session$/),
    expect.objectContaining({ method: "DELETE" }),
  );
});

it("streams a deterministic simulation, stores messages, and creates a retrievable roadmap", async () => {
  vi.stubEnv("NEXT_PUBLIC_USE_MOCKS", "true");
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  resetMockState();
  await auth.login(credentials);
  const session = await conversationApi.create();
  const events: ChatEvent[] = [];
  const signal = new AbortController().signal;
  for (const text of ["Halo", "Tim", "Sudah benar", MOCK_ROADMAP.content.career_path_code]) {
    await conversationApi.send(session.id, text, signal, (event) => events.push(event));
  }
  const latest = await conversationApi.get(session.id);
  expect(latest.status).toBe("completed");
  expect(latest.messages.filter((message) => message.role === "user")).toHaveLength(4);
  expect(latest.slots.work_style).toBe("Tim");
  const ready = events.find((event) => event.type === "roadmap_ready");
  expect(ready?.roadmapId).toBeTruthy();
  expect((await conversationApi.list())[0]?.id).toBe(session.id);
  const extra = await conversationApi.create();
  await conversationApi.abandon(extra.id);
  expect((await conversationApi.get(extra.id)).status).toBe("abandoned");
  await auth.logout();
  expect(fetch).not.toHaveBeenCalled();
});

it("rejects a non-streaming response from the real API", async () => {
  vi.stubEnv("NEXT_PUBLIC_USE_MOCKS", "false");
  const fetch = vi.fn().mockResolvedValue(json({}));
  vi.stubGlobal("fetch", fetch);
  await expect(
    conversationApi.send("session", "Halo", new AbortController().signal, vi.fn()),
  ).rejects.toThrow();
  expect(fetch).toHaveBeenCalledOnce();
});
