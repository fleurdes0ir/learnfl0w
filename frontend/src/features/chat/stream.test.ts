import { expect, it, vi } from "vitest";
import { readChatStream } from "./stream";

function bytes(input: string) {
  return new TextEncoder().encode(input);
}

function fragmented(input: string) {
  const encoded = bytes(input);
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of encoded) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  });
}

it("handles split UTF-8, CRLF frames, comments and multiple data lines", async () => {
  const onEvent = vi.fn();
  await readChatStream(
    fragmented(
      ': ping\r\n\r\ndata: {"type":"token",\r\ndata: "data":"belajar ✓"}\r\n\r\n' +
        'data: {"type":"slots","data":{"work_style":"tim"}}\n\n' +
        'data: {"type":"tool_status","data":{"state":"started"}}\n\n' +
        'data: {"type":"done","data":null}\n\n',
    ),
    new AbortController().signal,
    onEvent,
  );
  expect(onEvent.mock.calls.map(([event]) => event)).toEqual([
    { type: "token", text: "belajar ✓" },
    { type: "slots", slots: { work_style: "tim" } },
    { type: "tool_status", running: true },
    { type: "done" },
  ]);
});

it("waits through the end of the stream and surfaces a commit error after done", async () => {
  const onEvent = vi.fn();
  await expect(
    readChatStream(
      fragmented(
        'data: {"type":"done","data":null}\n\ndata: {"type":"error","data":"Internal error"}\n\n',
      ),
      new AbortController().signal,
      onEvent,
    ),
  ).rejects.toMatchObject({ rejected: false });
  expect(onEvent).toHaveBeenNthCalledWith(2, { type: "error", rejected: false });
});

it("rejects truncated streams and malformed payloads", async () => {
  for (const input of ['data: {"type":"token","data":"halo"}\n\n', "data: invalid\n\n"]) {
    await expect(
      readChatStream(fragmented(input), new AbortController().signal, vi.fn()),
    ).rejects.toThrow();
  }
});

it("cancels the reader and stops emitting when aborted", async () => {
  const abort = new AbortController();
  const cancel = vi.fn();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes('data: {"type":"token","data":"awal"}\n\n'));
    },
    cancel,
  });
  const onEvent = vi.fn(() => abort.abort());
  await expect(readChatStream(stream, abort.signal, onEvent)).rejects.toMatchObject({
    name: "AbortError",
  });
  expect(cancel).toHaveBeenCalledOnce();
  expect(onEvent).toHaveBeenCalledOnce();
});
