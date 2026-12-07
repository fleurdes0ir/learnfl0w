import { jsonResponse, problemResponse } from "./mock-response";
import { mockCatalog, resetMockCatalog } from "./mock-catalog";
import { CONVERSATIONS_PATH, type ConversationDetail } from "@/lib/api/conversation-contract";
import { id } from "@/lib/i18n/id";
import type {
  Grade,
  LoginRequest,
  RegisterRequest,
  FeedbackInput,
  Profile,
  ProfileInput,
  RoadmapDetail,
  TokenPair,
  TranscriptEntry,
  TranscriptEntryInput,
  TranscriptImportResult,
  User,
} from "@/lib/api/types";
import {
  MOCK_ADMIN_USER,
  MOCK_CAREER_PATHS,
  MOCK_COURSES,
  MOCK_HEALTH,
  MOCK_LLM_HEALTH,
  MOCK_PROFILE,
  MOCK_ROADMAP,
  MOCK_SESSION,
  MOCK_STUDENT_USER,
  MOCK_TRANSCRIPT,
} from "@/mocks/fixtures";

export interface MockRequestOptions {
  method: string;
  path: string;
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

interface MockAccount {
  user: User;
  passwordDigest?: string;
  profile: Profile | null;
  transcript: TranscriptEntry[];
  sessions: ConversationDetail[];
  roadmaps: RoadmapDetail[];
  feedback: FeedbackInput[];
}

interface MockSession {
  account: MockAccount;
  tokens: TokenPair;
}

const DEMO_PASSWORD = "secretpassword";
const VALID_GRADES = new Set<Grade>(["A", "AB", "B", "BC", "C", "D", "E"]);

function demoAccount(user: User): MockAccount {
  return {
    user,
    feedback: [],
    profile: { ...MOCK_PROFILE },
    transcript: MOCK_TRANSCRIPT.map((entry) => ({ ...entry })),
    sessions: [
      {
        id: MOCK_SESSION.id,
        status: MOCK_SESSION.status,
        started_at: MOCK_SESSION.started_at,
        ended_at: MOCK_SESSION.ended_at,
        state: "collecting",
        slots: MOCK_SESSION.slots ?? {},
        messages: [...(MOCK_SESSION.messages ?? [])],
        message_count: MOCK_SESSION.messages?.length ?? 0,
      },
    ],
    roadmaps: [
      { ...MOCK_ROADMAP, completed_node_ids: [...(MOCK_ROADMAP.completed_node_ids ?? [])] },
    ],
  };
}

const accounts = new Map<string, MockAccount>();
let activeSession: MockSession | null = null;
let tokenSequence = 0;

export function resetMockState(): void {
  activeSession = null;
  resetMockCatalog();
  accounts.clear();
  for (const user of [MOCK_STUDENT_USER, MOCK_ADMIN_USER]) {
    accounts.set(user.email, demoAccount(user));
  }
}

resetMockState();

async function digestMockPassword(password: string, accountId: string): Promise<string> {
  const bytes = new TextEncoder().encode(accountId + password);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).join(",");
}

function issueTokenPair(account: MockAccount): TokenPair {
  tokenSequence += 1;
  const tokens: TokenPair = {
    access_token: `mock-access-${account.user.role}-${tokenSequence}`,
    refresh_token: `mock-refresh-${tokenSequence}`,
    token_type: "bearer",
    expires_in: 1800,
  };
  activeSession = { account, tokens };
  return tokens;
}

function requireMockAuth(headers?: Record<string, string>): MockAccount | Response {
  const auth = headers?.Authorization ?? headers?.authorization;
  if (!activeSession || auth !== `Bearer ${activeSession.tokens.access_token}`) {
    return problemResponse(401, "Unauthorized", "Token autentikasi tidak valid.");
  }
  return activeSession.account;
}

function csvFields(line: string) {
  return (line.match(/(?<=^|,)(?:"(?:[^"]|"")*"|[^,]*)/g) ?? []).map((field) =>
    field
      .trim()
      .replace(/^"(.*)"$/, "$1")
      .replaceAll('""', '"'),
  );
}

function parseCsvMock(
  account: MockAccount,
  text: string,
  dryRun: boolean,
): TranscriptImportResult | Response {
  const lines = text
    .replace(/^\uFEFF/, "")
    .trimEnd()
    .split(/\r?\n/);
  const headers = csvFields(lines[0] ?? "").map((field) => field.toLowerCase());
  if (!headers.includes("nama_matkul") || !headers.includes("nilai")) {
    return problemResponse(
      422,
      "Validation error",
      "CSV wajib memuat kolom nama_matkul dan nilai.",
    );
  }
  const valid: TranscriptEntryInput[] = [];
  const invalid: NonNullable<TranscriptImportResult["invalid"]> = [];
  const seen = new Set<string>();

  lines.slice(1).forEach((raw, index) => {
    if (!raw.trim()) return;
    const parts = csvFields(raw);
    const line = index + 2;
    const name = parts[headers.indexOf("nama_matkul")] ?? "";
    const grade = (parts[headers.indexOf("nilai")] ?? "").toUpperCase() as Grade;
    const semester = parts[headers.indexOf("semester")];
    const semesterNum = semester ? Number(semester) : undefined;

    const matchedCourse = MOCK_COURSES.find(
      (course) =>
        course.name.toLowerCase() === name.toLowerCase() ||
        course.code.toLowerCase() === name.toLowerCase(),
    );

    if (!matchedCourse) {
      invalid.push({
        line,
        raw,
        reason: "Mata kuliah tidak ditemukan di katalog.",
        suggestions: MOCK_COURSES.slice(0, 2).map((course) => course.name),
      });
      return;
    }
    if (!VALID_GRADES.has(grade)) {
      invalid.push({
        line,
        raw,
        reason: "Nilai harus berupa A, AB, B, BC, C, D, atau E.",
      });
      return;
    }
    if (
      semesterNum !== undefined &&
      (!/^\d+$/.test(semester ?? "") || semesterNum < 1 || semesterNum > 8)
    ) {
      invalid.push({ line, raw, reason: "Semester harus bilangan bulat antara 1 dan 8." });
      return;
    }
    if (seen.has(matchedCourse.id)) {
      invalid.push({ line, raw, reason: "Mata kuliah tercantum lebih dari sekali." });
      return;
    }
    seen.add(matchedCourse.id);
    valid.push({ course_id: matchedCourse.id, grade_letter: grade, semester_taken: semesterNum });
  });

  if (!dryRun && valid.length > 0) {
    account.transcript = [
      ...account.transcript.filter((entry) => !seen.has(entry.course_id)),
      ...valid.map((entry, idx): TranscriptEntry => {
        const course = MOCK_COURSES.find((c) => c.id === entry.course_id);
        return {
          ...entry,
          id: `csv-${idx + 1}`,
          course_name: course?.name,
          source: "csv",
        };
      }),
    ];
  }

  return {
    dry_run: dryRun,
    valid,
    invalid,
    saved_count: dryRun ? 0 : valid.length,
  };
}

function streamMockConversation(
  account: MockAccount,
  session: ConversationDetail,
  content: string,
  signal?: AbortSignal,
) {
  const replies = id.chat.simulationReplies;
  const careerCode = MOCK_ROADMAP.content.career_path_code;
  const startedAt = new Date().toISOString();
  const slots = { ...session.slots };
  let state = session.state;
  let roadmap: RoadmapDetail | undefined;
  let reply: string = replies[0];
  if (state === "collecting" && session.messages.some((message) => message.role === "user")) {
    slots.work_style = content;
    state = "summarizing";
    reply = replies[1];
  } else if (state === "summarizing") {
    state = "choosing_path";
    reply = `${replies[2]} ${careerCode}`;
  } else if (state === "choosing_path") {
    reply = `${replies[2]} ${careerCode}`;
    if (content.trim().toUpperCase() === careerCode) {
      state = "done";
      reply = replies[3];
      roadmap = {
        ...MOCK_ROADMAP,
        id: crypto.randomUUID(),
        completed_node_ids: [],
        created_at: startedAt,
      };
    }
  }

  const frames: { type: string; data: unknown }[] = [
    ...reply.split(/(?<= )/).map((text) => ({ type: "token", data: text })),
    { type: "slots", data: slots },
    ...(roadmap ? [{ type: "roadmap_ready", data: { roadmap_id: roadmap.id } }] : []),
    { type: "done", data: null },
  ];
  let next = 0;
  let cancelled = false;
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    cancel() {
      cancelled = true;
    },
    async pull(controller) {
      await new Promise((resolve) => setTimeout(resolve, 20));
      if (cancelled) return;
      if (signal?.aborted) {
        controller.close();
        return;
      }
      const frame = frames[next++];
      if (frame) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(frame)}\n\n`));
        return;
      }
      session.slots = slots;
      session.state = state;
      session.messages.push(
        { id: crypto.randomUUID(), content, role: "user", created_at: startedAt },
        { id: crypto.randomUUID(), content: reply, role: "assistant", created_at: startedAt },
      );
      session.message_count = session.messages.length;
      if (roadmap) {
        session.status = "completed";
        session.ended_at = startedAt;
        account.roadmaps.unshift(roadmap);
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream" } });
}

export async function handleMockRequest(options: MockRequestOptions): Promise<Response> {
  const method = options.method.toUpperCase();
  const path = options.path.split("?")[0] ?? options.path;

  if (method === "GET" && path === "/healthz") {
    return jsonResponse(MOCK_HEALTH);
  }
  if (method === "GET" && path === "/healthz/llm") {
    return jsonResponse(MOCK_LLM_HEALTH);
  }

  if (method === "POST" && path === "/api/v1/auth/login") {
    const { email, password } = (options.body ?? {}) as Partial<LoginRequest>;
    const account = accounts.get(email?.trim().toLowerCase() ?? "");
    if (
      !account ||
      !password ||
      (account.passwordDigest
        ? account.passwordDigest !== (await digestMockPassword(password, account.user.id))
        : password !== DEMO_PASSWORD)
    ) {
      return problemResponse(401, "Unauthorized", "Email atau kata sandi tidak valid.");
    }
    return jsonResponse(issueTokenPair(account));
  }

  if (method === "POST" && path === "/api/v1/auth/register") {
    const payload = (options.body ?? {}) as Partial<RegisterRequest>;
    const email = payload.email?.trim().toLowerCase();
    if (
      !email ||
      !payload.password ||
      payload.password.length < 10 ||
      payload.password.length > 128
    ) {
      return problemResponse(
        422,
        "Validation error",
        "Gunakan email dan kata sandi 10–128 karakter.",
      );
    }
    const id = crypto.randomUUID();
    const passwordDigest = await digestMockPassword(payload.password, id);
    if (accounts.has(email)) {
      return problemResponse(409, "Conflict", "Email sudah terdaftar.");
    }
    const account: MockAccount = {
      user: { id, email, role: "student", has_profile: false },
      passwordDigest,
      profile: null,
      transcript: [],
      sessions: [],
      feedback: [],
      roadmaps: [],
    };
    accounts.set(email, account);
    return jsonResponse(issueTokenPair(account), 201);
  }

  if (method === "POST" && path === "/api/v1/auth/refresh") {
    const payload = (options.body ?? {}) as { refresh_token?: string };
    if (!activeSession || payload.refresh_token !== activeSession.tokens.refresh_token) {
      return problemResponse(401, "Unauthorized", "Refresh token tidak valid atau sudah dicabut.");
    }
    return jsonResponse(issueTokenPair(activeSession.account));
  }

  const account = requireMockAuth(options.headers);
  if (account instanceof Response) {
    return account;
  }

  if (method === "POST" && path === "/api/v1/auth/logout") {
    const payload = (options.body ?? {}) as { refresh_token?: string };
    if (payload.refresh_token !== activeSession?.tokens.refresh_token) {
      return problemResponse(401, "Unauthorized", "Refresh token tidak valid atau sudah dicabut.");
    }
    activeSession = null;
    return new Response(null, { status: 204 });
  }

  if (path === "/api/v1/auth/me") {
    if (method === "GET") {
      return jsonResponse({ ...account.user, has_profile: Boolean(account.profile) });
    }
    if (method === "DELETE") {
      accounts.delete(account.user.email);
      activeSession = null;
      return new Response(null, { status: 204 });
    }
  }

  if (path === "/api/v1/profile") {
    if (method === "GET") {
      return account.profile
        ? jsonResponse(account.profile)
        : problemResponse(404, "Not Found", "Profil mahasiswa belum diisi.");
    }
    if (method === "PUT") {
      const input = options.body as ProfileInput | undefined;
      if (!input || !input.consent) {
        return problemResponse(
          422,
          "Validation error",
          "Persetujuan pemrosesan data wajib dicentang.",
        );
      }
      account.profile = {
        ...input,
        work_style: account.profile?.work_style ?? null,
        consent_at: account.profile?.consent_at ?? new Date().toISOString(),
      };
      return jsonResponse(account.profile);
    }
  }

  if (method === "GET" && path === "/api/v1/courses") {
    const mappableOnly =
      options.query?.mappable_only === true || options.query?.mappable_only === "true";
    return jsonResponse(mappableOnly ? MOCK_COURSES.filter((c) => c.is_mappable) : MOCK_COURSES);
  }

  if (path === "/api/v1/transcript") {
    if (method === "GET") {
      return jsonResponse(account.transcript);
    }
    if (method === "PUT") {
      const entries = (options.body as TranscriptEntryInput[] | undefined) ?? [];
      account.transcript = entries.map((entry, index) => {
        const course = MOCK_COURSES.find((c) => c.id === entry.course_id);
        return {
          ...entry,
          id: `manual-${index + 1}`,
          course_name: course?.name ?? "Mata Kuliah",
          source: "manual",
        };
      });
      return jsonResponse(account.transcript);
    }
  }

  if (method === "POST" && path === "/api/v1/transcript/import") {
    const dryRun = options.query?.dry_run !== false && options.query?.dry_run !== "false";
    let csvText = "";
    if (options.body instanceof FormData) {
      const file = options.body.get("file");
      if (file instanceof File) {
        if (file.size > 1024 * 1024) {
          return problemResponse(422, "Validation error", "Ukuran berkas melebihi 1 MiB.");
        }
        csvText = await file.text();
      }
    }
    const result = parseCsvMock(account, csvText, dryRun);
    return result instanceof Response ? result : jsonResponse(result);
  }

  if (path === CONVERSATIONS_PATH) {
    if (method === "GET") {
      const sessions = options.query?.include_completed
        ? account.sessions
        : account.sessions.filter(({ status }) => status === "active");
      return jsonResponse(
        sessions.map(({ messages, ...session }) => ({
          ...session,
          message_count: messages.length,
        })),
      );
    }
    if (method === "POST") {
      const { profile } = account;
      const created: ConversationDetail = {
        id: crypto.randomUUID(),
        status: "active",
        state: "collecting",
        slots: profile
          ? {
              interests: profile.interests ?? [],
              current_skills: profile.current_skills ?? [],
              hours_per_week: profile.hours_per_week,
              internship_target: profile.internship_target,
              budget_pref: profile.budget_pref,
            }
          : {},
        started_at: new Date().toISOString(),
        ended_at: null,
        message_count: 0,
        messages: [],
      };
      account.sessions = [created, ...account.sessions];
      const { messages, ...summary } = created;
      return jsonResponse({ ...summary, message_count: messages.length }, 201);
    }
  }

  if (path.startsWith(`${CONVERSATIONS_PATH}/`)) {
    const [sessionId, ...suffix] = path.slice(CONVERSATIONS_PATH.length + 1).split("/");
    const found = account.sessions.find((session) => session.id === sessionId);
    if (!found) return problemResponse(404, "Not Found", id.errors.notFound);
    if (suffix.join("/") === "messages/stream" && method === "POST") {
      const body = options.body as { content?: unknown } | undefined;
      if (
        found.status !== "active" ||
        typeof body?.content !== "string" ||
        !body.content.trim() ||
        body.content.length > 2000
      ) {
        return problemResponse(422, "Validation error", id.errors.validation);
      }
      return streamMockConversation(account, found, body.content, options.signal);
    }
    if (!suffix.length && method === "GET") return jsonResponse(found);
    if (!suffix.length && method === "DELETE") {
      found.status = "abandoned";
      return new Response(null, { status: 204 });
    }
  }

  if (method === "GET" && path === "/api/v1/roadmaps") {
    const page = Number(options.query?.page ?? 1);
    const pageSize = Number(options.query?.page_size ?? 20);
    const start = (page - 1) * pageSize;
    return jsonResponse({
      page,
      page_size: pageSize,
      total: account.roadmaps.length,
      items: account.roadmaps.slice(start, start + pageSize).map((rm) => ({
        id: rm.id,
        career_path_code: rm.content.career_path_code,
        version: rm.version,
        source: rm.source,
        created_at: rm.created_at,
      })),
    });
  }

  const roadmapMatch = path.match(/^\/api\/v1\/roadmaps\/([^/]+)$/);
  if (method === "DELETE" && roadmapMatch) {
    if (!account.roadmaps.some(({ id }) => id === roadmapMatch[1]))
      return problemResponse(404, "Not Found", id.errors.notFound);
    account.roadmaps = account.roadmaps.filter(({ id }) => id !== roadmapMatch[1]);
    return new Response(null, { status: 204 });
  }
  if (method === "GET" && roadmapMatch) {
    const roadmap = account.roadmaps.find((rm) => rm.id === roadmapMatch[1]);
    return roadmap
      ? jsonResponse(roadmap)
      : problemResponse(404, "Not Found", "Roadmap tidak ditemukan.");
  }

  const progressMatch = path.match(/^\/api\/v1\/roadmaps\/([^/]+)\/progress$/);
  if (method === "PUT" && progressMatch) {
    const roadmap = account.roadmaps.find((rm) => rm.id === progressMatch[1]);
    if (!roadmap) {
      return problemResponse(404, "Not Found", "Roadmap tidak ditemukan.");
    }
    const payload = (options.body ?? {}) as { node_id?: string; completed?: boolean };
    if (!payload.node_id) {
      return problemResponse(422, "Validation error", "node_id wajib diisi.");
    }
    const set = new Set(roadmap.completed_node_ids ?? []);
    if (payload.completed) {
      set.add(payload.node_id);
    } else {
      set.delete(payload.node_id);
    }
    roadmap.completed_node_ids = Array.from(set);
    return new Response(null, { status: 204 });
  }

  if (method === "GET" && path === "/api/v1/career-paths") {
    return jsonResponse(MOCK_CAREER_PATHS);
  }
  const catalog = mockCatalog(options, account.user.role);
  if (catalog) return catalog;

  if (method === "POST" && path === "/api/v1/events") {
    return new Response(null, { status: 202 });
  }
  if (method === "POST" && path === "/api/v1/feedback") {
    const data = options.body as FeedbackInput;
    const owned = data?.target_type === "session" ? account.sessions : account.roadmaps;
    if (
      !data ||
      !owned.some(({ id }) => id === data.target_id) ||
      !Number.isInteger(data.rating) ||
      data.rating < 1 ||
      data.rating > 5
    ) {
      return problemResponse(422, "Validation error", id.errors.validation);
    }
    account.feedback.push(data);
    return new Response(null, { status: 201 });
  }

  return problemResponse(404, "Not Found", `Endpoint simulasi tidak ditemukan: ${method} ${path}`);
}
