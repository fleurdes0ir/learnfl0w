import { id } from "@/lib/i18n/id";

export type ChatEvent =
  | { type: "token"; text: string }
  | { type: "slots"; slots: Record<string, unknown> }
  | { type: "tool_status"; running: boolean }
  | { type: "roadmap_ready"; roadmapId: string }
  | { type: "error"; rejected: boolean }
  | { type: "done" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function parseEvent(payload: string): ChatEvent | undefined {
  const envelope: unknown = JSON.parse(payload);
  if (!isRecord(envelope)) throw new Error(id.chat.interrupted);
  const { type, data } = envelope;
  switch (type) {
    case "token":
      if (typeof data === "string") return { type, text: data };
      break;
    case "slots":
      if (isRecord(data)) return { type, slots: data };
      break;
    case "tool_status":
      if (isRecord(data) && (data.state === "started" || data.state === "finished")) {
        return { type, running: data.state === "started" };
      }
      break;
    case "roadmap_ready":
      if (
        isRecord(data) &&
        typeof data.roadmap_id === "string" &&
        /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(data.roadmap_id)
      ) {
        return { type, roadmapId: data.roadmap_id };
      }
      break;
    case "error":
      return {
        type,
        rejected:
          typeof data === "string" &&
          [
            "Message rejected by input filter",
            "Maximum turns reached for this session",
            "Message too long (max 4000 chars)",
          ].includes(data),
      };
    case "done":
      return { type };
    default:
      return undefined;
  }
  throw new Error(id.chat.interrupted);
}

export async function readChatStream(
  stream: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  onEvent: (event: ChatEvent) => void,
) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let data: string[] = [];
  let done = false;
  let failure: Extract<ChatEvent, { type: "error" }> | undefined;
  const abort = () => {
    void reader.cancel().catch(() => undefined);
  };
  signal.addEventListener("abort", abort, { once: true });

  function frame() {
    if (!data.length) return;
    const payload = data.join("\n");
    data = [];
    let event: ChatEvent | undefined;
    try {
      event = parseEvent(payload);
    } catch {
      throw new Error(id.chat.interrupted);
    }
    if (!event) return;
    if (event.type === "done") done = true;
    if (event.type === "error") failure = event;
    onEvent(event);
  }

  function consume(end: boolean) {
    let start = 0;
    const endings = /\r\n|[\r\n]/g;
    for (const match of buffer.matchAll(endings)) {
      const index = match.index;
      if (!end && match[0] === "\r" && index === buffer.length - 1) break;
      const line = buffer.slice(start, index);
      start = index + match[0].length;
      if (!line) frame();
      else if (line === "data") data.push("");
      else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
    }
    buffer = buffer.slice(start);
  }

  try {
    signal.throwIfAborted();
    for (;;) {
      const chunk = await reader.read();
      signal.throwIfAborted();
      buffer += decoder.decode(chunk.value, { stream: !chunk.done });
      consume(chunk.done);
      if (chunk.done) break;
    }
    if (failure) throw new ChatStreamError(failure.rejected);
    if (!done) throw new Error(id.chat.interrupted);
  } finally {
    signal.removeEventListener("abort", abort);
    abort();
    reader.releaseLock();
  }
}

export class ChatStreamError extends Error {
  constructor(readonly rejected: boolean) {
    super(rejected ? id.chat.rejected : id.chat.streamError);
  }
}
