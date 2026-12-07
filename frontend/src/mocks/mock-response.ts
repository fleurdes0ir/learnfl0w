import type { Problem } from "@/lib/api/types";

export function problemResponse(status: number, title: string, detail: string): Response {
  const problem: Problem = { type: "about:blank", title, status, detail };
  return new Response(JSON.stringify(problem), {
    status,
    headers: { "Content-Type": "application/problem+json" },
  });
}

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
