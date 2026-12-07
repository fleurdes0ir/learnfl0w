import type {
  Grade,
  LoginRequest,
  RegisterRequest,
  Problem,
  Profile,
  ProfileInput,
  RoadmapDetail,
  SessionDetail,
  TokenPair,
  TranscriptEntry,
  TranscriptEntryInput,
  TranscriptImportResult,
  User,
} from "@/lib/api/types";
import {
  MOCK_ADMIN_USER,
  MOCK_CAREER_PATHS,
  MOCK_CERTIFICATIONS,
  MOCK_COURSES,
  MOCK_HEALTH,
  MOCK_LLM_HEALTH,
  MOCK_MATERIALS,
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
}

interface MockAccount {
  user: User;
  passwordDigest?: string;
  profile: Profile | null;
  transcript: TranscriptEntry[];
  sessions: SessionDetail[];
  roadmaps: RoadmapDetail[];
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
    profile: { ...MOCK_PROFILE },
    transcript: MOCK_TRANSCRIPT.map((entry) => ({ ...entry })),
    sessions: [{ ...MOCK_SESSION, messages: [...(MOCK_SESSION.messages ?? [])] }],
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

function problemResponse(status: number, title: string, detail: string): Response {
  const problem: Problem = { type: "about:blank", title, status, detail };
  return new Response(JSON.stringify(problem), {
    status,
    headers: { "Content-Type": "application/problem+json" },
  });
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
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

function parseCsvMock(account: MockAccount, text: string, dryRun: boolean): TranscriptImportResult {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  const valid: TranscriptEntryInput[] = [];
  const invalid: NonNullable<TranscriptImportResult["invalid"]> = [];

  lines.forEach((raw, index) => {
    if (index === 0 && raw.toLowerCase().startsWith("nama_matkul")) {
      return;
    }
    const parts = raw.split(",").map((part) => part.trim());
    const name = parts[0] ?? "";
    const grade = (parts[1] ?? "").toUpperCase() as Grade;
    const semesterNum = parts[2] ? Number(parts[2]) : undefined;

    const matchedCourse = MOCK_COURSES.find(
      (course) =>
        course.name.toLowerCase() === name.toLowerCase() ||
        course.code.toLowerCase() === name.toLowerCase(),
    );

    if (!matchedCourse) {
      invalid.push({
        line: index + 1,
        raw,
        reason: "Mata kuliah tidak ditemukan di katalog.",
        suggestions: MOCK_COURSES.slice(0, 2).map((course) => course.name),
      });
      return;
    }
    if (!VALID_GRADES.has(grade)) {
      invalid.push({
        line: index + 1,
        raw,
        reason: "Nilai harus berupa A, AB, B, BC, C, D, atau E.",
      });
      return;
    }
    valid.push({
      course_id: matchedCourse.id,
      grade_letter: grade,
      semester_taken: Number.isFinite(semesterNum) ? semesterNum : matchedCourse.semester,
    });
  });

  if (!dryRun && valid.length > 0) {
    account.transcript = valid.map((entry, idx) => {
      const course = MOCK_COURSES.find((c) => c.id === entry.course_id);
      return {
        ...entry,
        id: `csv-${idx + 1}`,
        course_name: course?.name,
        source: "csv",
      };
    });
  }

  return {
    dry_run: dryRun,
    valid,
    invalid,
    saved_count: dryRun ? 0 : valid.length,
  };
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

  if (path === "/api/v1/me") {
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
        consent_at: new Date().toISOString(),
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
        csvText = await file.text();
      }
    }
    return jsonResponse(parseCsvMock(account, csvText, dryRun));
  }

  if (path === "/api/v1/sessions") {
    if (method === "GET") {
      return jsonResponse({
        page: 1,
        page_size: 20,
        total: account.sessions.length,
        items: account.sessions,
      });
    }
    if (method === "POST") {
      const created: SessionDetail = {
        id: `ss-${Date.now()}`,
        status: "active",
        slots: account.profile
          ? {
              interests: account.profile.interests ?? [],
              current_skills: account.profile.current_skills ?? [],
              hours_per_week: account.profile.hours_per_week,
              internship_target: account.profile.internship_target,
              budget_pref: account.profile.budget_pref,
            }
          : {},
        started_at: new Date().toISOString(),
        ended_at: null,
        roadmap_id: null,
        messages: [
          {
            id: `msg-${Date.now()}`,
            role: "assistant",
            content:
              "Halo! Ceritakan gaya belajar atau topik IT yang ingin kamu perdalam untuk magang nanti.",
            created_at: new Date().toISOString(),
          },
        ],
      };
      account.sessions = [created, ...account.sessions];
      return jsonResponse(created, 201);
    }
  }

  const sessionMatch = path.match(/^\/api\/v1\/sessions\/([^/]+)$/);
  if (sessionMatch) {
    const sessionId = sessionMatch[1];
    const found = account.sessions.find((s) => s.id === sessionId);
    if (!found) {
      return problemResponse(404, "Not Found", "Sesi konsultasi tidak ditemukan.");
    }
    if (method === "GET") {
      return jsonResponse(found);
    }
    if (method === "DELETE") {
      account.sessions = account.sessions.filter((s) => s.id !== sessionId);
      return new Response(null, { status: 204 });
    }
  }

  if (method === "GET" && path === "/api/v1/roadmaps") {
    return jsonResponse({
      page: 1,
      page_size: 20,
      total: account.roadmaps.length,
      items: account.roadmaps.map((rm) => ({
        id: rm.id,
        career_path_code: rm.content.career_path_code,
        version: rm.version,
        source: rm.source,
        created_at: rm.created_at,
      })),
    });
  }

  const roadmapMatch = path.match(/^\/api\/v1\/roadmaps\/([^/]+)$/);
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
  if (method === "GET" && path === "/api/v1/certifications") {
    return jsonResponse({
      page: 1,
      page_size: 20,
      total: MOCK_CERTIFICATIONS.length,
      items: MOCK_CERTIFICATIONS,
    });
  }
  if (method === "GET" && path === "/api/v1/materials") {
    return jsonResponse({
      page: 1,
      page_size: 20,
      total: MOCK_MATERIALS.length,
      items: MOCK_MATERIALS,
    });
  }

  if (method === "POST" && path === "/api/v1/events") {
    return new Response(null, { status: 202 });
  }
  if (method === "POST" && path === "/api/v1/feedback") {
    return new Response(null, { status: 201 });
  }
  if (method === "POST" && path === "/api/v1/link-reports") {
    return new Response(null, { status: 201 });
  }

  return problemResponse(404, "Not Found", `Endpoint simulasi tidak ditemukan: ${method} ${path}`);
}
