import type {
  Grade,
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

interface MockState {
  currentUser: User | null;
  profile: Profile | null;
  transcript: TranscriptEntry[];
  sessions: SessionDetail[];
  roadmaps: RoadmapDetail[];
  refreshCounter: number;
  currentRefreshToken: string;
}

const VALID_GRADES = new Set<Grade>(["A", "AB", "B", "BC", "C", "D", "E"]);

function createInitialState(): MockState {
  return {
    currentUser: null,
    profile: { ...MOCK_PROFILE },
    transcript: MOCK_TRANSCRIPT.map((entry) => ({ ...entry })),
    sessions: [{ ...MOCK_SESSION, messages: [...(MOCK_SESSION.messages ?? [])] }],
    roadmaps: [
      {
        ...MOCK_ROADMAP,
        completed_node_ids: [...(MOCK_ROADMAP.completed_node_ids ?? [])],
      },
    ],
    refreshCounter: 1,
    currentRefreshToken: "mock-refresh-1",
  };
}

let state: MockState = createInitialState();

export function resetMockState(): void {
  state = createInitialState();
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

function issueTokenPair(user: User): TokenPair {
  state.currentUser = user;
  state.refreshCounter += 1;
  state.currentRefreshToken = `mock-refresh-${state.refreshCounter}`;
  return {
    access_token: `mock-access-${user.role}-${state.refreshCounter}`,
    refresh_token: state.currentRefreshToken,
    token_type: "bearer",
    expires_in: 1800,
  };
}

function requireMockAuth(headers?: Record<string, string>): User | Response {
  const auth = headers?.Authorization ?? headers?.authorization;
  if (!auth || !auth.startsWith("Bearer ")) {
    return problemResponse(401, "Unauthorized", "Token autentikasi tidak ditemukan.");
  }
  if (!state.currentUser) {
    state.currentUser = auth.includes("admin") ? MOCK_ADMIN_USER : MOCK_STUDENT_USER;
  }
  return state.currentUser;
}

function parseCsvMock(text: string, dryRun: boolean): TranscriptImportResult {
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
    state.transcript = valid.map((entry, idx) => {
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
    const payload = (options.body ?? {}) as { email?: string; password?: string };
    if (!payload.email || !payload.password) {
      return problemResponse(401, "Unauthorized", "Email atau password tidak valid.");
    }
    const user =
      payload.email === MOCK_ADMIN_USER.email ? MOCK_ADMIN_USER : { ...MOCK_STUDENT_USER, email: payload.email };
    return jsonResponse(issueTokenPair(user));
  }

  if (method === "POST" && path === "/api/v1/auth/register") {
    const payload = (options.body ?? {}) as { email?: string; password?: string };
    if (!payload.email || !payload.password || payload.password.length < 10) {
      return problemResponse(422, "Validation error", "Password minimal 10 karakter.");
    }
    if (payload.email === MOCK_STUDENT_USER.email) {
      return problemResponse(409, "Conflict", "Email sudah terdaftar.");
    }
    const newUser: User = {
      id: "33333333-3333-4333-8333-333333333333",
      email: payload.email,
      role: "student",
      has_profile: false,
    };
    state.profile = null;
    return jsonResponse(issueTokenPair(newUser), 201);
  }

  if (method === "POST" && path === "/api/v1/auth/refresh") {
    const payload = (options.body ?? {}) as { refresh_token?: string };
    if (!payload.refresh_token || payload.refresh_token !== state.currentRefreshToken) {
      return problemResponse(401, "Unauthorized", "Refresh token tidak valid atau sudah dicabut.");
    }
    return jsonResponse(issueTokenPair(state.currentUser ?? MOCK_STUDENT_USER));
  }

  if (method === "POST" && path === "/api/v1/auth/logout") {
    state.currentUser = null;
    return new Response(null, { status: 204 });
  }

  const authed = requireMockAuth(options.headers);
  if (authed instanceof Response) {
    return authed;
  }

  if (path === "/api/v1/me") {
    if (method === "GET") {
      return jsonResponse({ ...authed, has_profile: Boolean(state.profile) });
    }
    if (method === "DELETE") {
      state.currentUser = null;
      state.profile = null;
      state.transcript = [];
      return new Response(null, { status: 204 });
    }
  }

  if (path === "/api/v1/profile") {
    if (method === "GET") {
      return state.profile
        ? jsonResponse(state.profile)
        : problemResponse(404, "Not Found", "Profil mahasiswa belum diisi.");
    }
    if (method === "PUT") {
      const input = options.body as ProfileInput | undefined;
      if (!input || !input.consent) {
        return problemResponse(422, "Validation error", "Persetujuan pemrosesan data wajib dicentang.");
      }
      state.profile = {
        ...input,
        work_style: state.profile?.work_style ?? null,
        consent_at: new Date().toISOString(),
      };
      return jsonResponse(state.profile);
    }
  }

  if (method === "GET" && path === "/api/v1/courses") {
    const mappableOnly = options.query?.mappable_only === true || options.query?.mappable_only === "true";
    return jsonResponse(mappableOnly ? MOCK_COURSES.filter((c) => c.is_mappable) : MOCK_COURSES);
  }

  if (path === "/api/v1/transcript") {
    if (method === "GET") {
      return jsonResponse(state.transcript);
    }
    if (method === "PUT") {
      const entries = (options.body as TranscriptEntryInput[] | undefined) ?? [];
      state.transcript = entries.map((entry, index) => {
        const course = MOCK_COURSES.find((c) => c.id === entry.course_id);
        return {
          ...entry,
          id: `manual-${index + 1}`,
          course_name: course?.name ?? "Mata Kuliah",
          source: "manual",
        };
      });
      return jsonResponse(state.transcript);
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
    return jsonResponse(parseCsvMock(csvText, dryRun));
  }

  if (path === "/api/v1/sessions") {
    if (method === "GET") {
      return jsonResponse({
        page: 1,
        page_size: 20,
        total: state.sessions.length,
        items: state.sessions,
      });
    }
    if (method === "POST") {
      const created: SessionDetail = {
        id: `ss-${Date.now()}`,
        status: "active",
        slots: state.profile
          ? {
              interests: state.profile.interests ?? [],
              current_skills: state.profile.current_skills ?? [],
              hours_per_week: state.profile.hours_per_week,
              internship_target: state.profile.internship_target,
              budget_pref: state.profile.budget_pref,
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
      state.sessions = [created, ...state.sessions];
      return jsonResponse(created, 201);
    }
  }

  const sessionMatch = path.match(/^\/api\/v1\/sessions\/([^/]+)$/);
  if (sessionMatch) {
    const sessionId = sessionMatch[1];
    const found = state.sessions.find((s) => s.id === sessionId);
    if (!found) {
      return problemResponse(404, "Not Found", "Sesi konsultasi tidak ditemukan.");
    }
    if (method === "GET") {
      return jsonResponse(found);
    }
    if (method === "DELETE") {
      state.sessions = state.sessions.filter((s) => s.id !== sessionId);
      return new Response(null, { status: 204 });
    }
  }

  if (method === "GET" && path === "/api/v1/roadmaps") {
    return jsonResponse({
      page: 1,
      page_size: 20,
      total: state.roadmaps.length,
      items: state.roadmaps.map((rm) => ({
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
    const roadmap = state.roadmaps.find((rm) => rm.id === roadmapMatch[1]);
    return roadmap
      ? jsonResponse(roadmap)
      : problemResponse(404, "Not Found", "Roadmap tidak ditemukan.");
  }

  const progressMatch = path.match(/^\/api\/v1\/roadmaps\/([^/]+)\/progress$/);
  if (method === "PUT" && progressMatch) {
    const roadmap = state.roadmaps.find((rm) => rm.id === progressMatch[1]);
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
    return jsonResponse({ page: 1, page_size: 20, total: MOCK_CERTIFICATIONS.length, items: MOCK_CERTIFICATIONS });
  }
  if (method === "GET" && path === "/api/v1/materials") {
    return jsonResponse({ page: 1, page_size: 20, total: MOCK_MATERIALS.length, items: MOCK_MATERIALS });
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
