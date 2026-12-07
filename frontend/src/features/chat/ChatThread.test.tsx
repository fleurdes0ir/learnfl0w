import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { ConversationDetail } from "@/lib/api/conversation-contract";
import { id } from "@/lib/i18n/id";
import { ChatThread } from "./ChatThread";
import { conversationApi } from "./conversation-api";

const date = "2026-12-07T00:00:00Z";
const session: ConversationDetail = {
  id: "session",
  state: "collecting",
  status: "active",
  slots: {},
  message_count: 0,
  started_at: date,
  messages: [],
};
const message = "Halo";
const stored: ConversationDetail = {
  ...session,
  message_count: 2,
  messages: [
    { id: "user", role: "user", content: message, created_at: date },
    { id: "assistant", role: "assistant", content: "<b>Balasan</b>", created_at: date },
  ],
};

function submit() {
  fireEvent.change(screen.getByRole("textbox", { name: id.chat.message }), {
    target: { value: message },
  });
  fireEvent.click(screen.getByRole("button", { name: id.chat.send }));
}

afterEach(() => {
  vi.restoreAllMocks();
});

it("replaces streamed bubbles with persisted messages and renders AI text safely", async () => {
  vi.spyOn(conversationApi, "send").mockImplementation(async (_id, _text, _signal, event) => {
    event({ type: "token", text: "<b>Balasan</b>" });
    event({ type: "done" });
  });
  vi.spyOn(conversationApi, "get").mockResolvedValue(stored);
  const { container } = render(
    <ChatThread initial={session} onChange={vi.fn()} onAbandon={vi.fn()} />,
  );
  submit();
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  expect(screen.getAllByText(message)).toHaveLength(1);
  expect(screen.getAllByText("<b>Balasan</b>")).toHaveLength(1);
  expect(container.querySelector("b")).toBeNull();
});

it("cancels the stream and does not resend if the interrupted turn later appears in history", async () => {
  const send = vi
    .spyOn(conversationApi, "send")
    .mockImplementation(
      (_id, _text, signal) =>
        new Promise<void>((_, reject) =>
          signal.addEventListener("abort", () => reject(signal.reason), { once: true }),
        ),
    );
  vi.spyOn(conversationApi, "get").mockResolvedValueOnce(session).mockResolvedValueOnce(stored);
  render(<ChatThread initial={session} onChange={vi.fn()} onAbandon={vi.fn()} />);
  submit();
  fireEvent.click(screen.getByRole("button", { name: id.chat.stop }));
  expect(await screen.findByText(id.chat.stopped)).toBeVisible();
  fireEvent.click(await screen.findByRole("button", { name: id.chat.retrySend }));
  expect(await screen.findByText("<b>Balasan</b>")).toBeVisible();
  expect(send).toHaveBeenCalledOnce();
  expect(screen.getAllByText(message)).toHaveLength(1);
});

it("requires confirmation before abandoning a conversation", async () => {
  const abandon = vi.spyOn(conversationApi, "abandon").mockResolvedValue();
  const onAbandon = vi.fn();
  render(<ChatThread initial={session} onChange={vi.fn()} onAbandon={onAbandon} />);
  fireEvent.click(screen.getByRole("button", { name: id.chat.abandon }));
  expect(screen.getByText(id.chat.confirmAbandon)).toBeVisible();
  expect(abandon).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: id.chat.abandon }));
  await waitFor(() => expect(onAbandon).toHaveBeenCalledOnce());
  expect(abandon).toHaveBeenCalledWith(session.id);
  expect(abandon).toHaveBeenCalledOnce();
});
