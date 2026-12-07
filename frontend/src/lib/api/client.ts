import type {
  CareerPath,
  CertificationPage,
  Course,
  EventInput,
  FeedbackInput,
  Health,
  LlmHealth,
  LoginRequest,
  MaterialPage,
  Problem,
  Profile,
  ProfileInput,
  RegisterRequest,
  RoadmapDetail,
  RoadmapPage,
  SessionDetail,
  SessionPage,
  TokenPair,
  TranscriptEntry,
  TranscriptEntryInput,
  TranscriptImportResult,
  User,
} from "@/lib/api/types";
import { apiUrl, isMockModeEnabled } from "@/lib/config";
import { id } from "@/lib/i18n/id";

export type QueryParams = Record<string, string | number | boolean | undefined | null>;

export interface AuthTransport {
  getAccessToken: () => string | null;
  refreshSession: () => Promise<string | null>;
  onAuthFailure: () => void;
}

let authTransport: AuthTransport = {
  getAccessToken: () => null,
  refreshSession: async () => null,
  onAuthFailure: () => {},
};

let inflightRefresh: Promise<string | null> | null = null;

export function configureAuthTransport(transport: AuthTransport): void {
  authTransport = transport;
  inflightRefresh = null;
}

export async function runSingleFlightRefresh(): Promise<string | null> {
  if (!inflightRefresh) {
    const refresh = authTransport.refreshSession().finally(() => {
      if (inflightRefresh === refresh) inflightRefresh = null;
    });
    inflightRefresh = refresh;
  }
  return inflightRefresh;
}

export class ApiError extends Error {
  readonly status: number;
  readonly problem: Problem;
  readonly retryAfter?: number;

  constructor(status: number, problem: Problem, retryAfter?: number) {
    super(problem.detail ?? problem.title);
    this.name = "ApiError";
    this.status = status;
    this.problem = problem;
    this.retryAfter = retryAfter;
  }
}

export function fallbackMessageForStatus(status: number): string {
  switch (status) {
    case 401:
      return id.errors.unauthorized;
    case 403:
      return id.errors.forbidden;
    case 404:
      return id.errors.notFound;
    case 409:
      return id.errors.conflict;
    case 422:
      return id.errors.validation;
    case 429:
      return id.errors.rateLimited;
    default:
      return status >= 500 ? id.errors.server : id.errors.unknown;
  }
}

export async function parseProblem(response: Response): Promise<Problem> {
  const fallback: Problem = {
    type: "about:blank",
    title: response.statusText || id.common.errorTitle,
    status: response.status,
    detail: fallbackMessageForStatus(response.status),
  };

  try {
    const text = await response.text();
    if (!text) {
      return fallback;
    }
    const parsed = JSON.parse(text) as Partial<Problem>;
    return {
      type: typeof parsed.type === "string" ? parsed.type : fallback.type,
      title: typeof parsed.title === "string" ? parsed.title : fallback.title,
      status: typeof parsed.status === "number" ? parsed.status : response.status,
      detail: typeof parsed.detail === "string" ? parsed.detail : fallback.detail,
      errors: Array.isArray(parsed.errors) ? parsed.errors : undefined,
    };
  } catch {
    return fallback;
  }
}

function buildUrl(path: string, query?: QueryParams): string {
  const base = apiUrl(path);
  if (!query) {
    return base;
  }
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  query?: QueryParams;
  body?: unknown;
  auth?: boolean;
  retryAuth?: boolean;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

async function executeFetch(
  path: string,
  options: RequestOptions,
  overrideToken?: string | null,
): Promise<Response> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = { ...(options.headers ?? {}) };

  const shouldAttachAuth = options.auth !== false;
  const token = overrideToken !== undefined ? overrideToken : authTransport.getAccessToken();
  if (shouldAttachAuth && token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let bodyInit: BodyInit | undefined;
  if (options.body instanceof FormData) {
    bodyInit = options.body;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = headers["Content-Type"] ?? "application/json";
    bodyInit = JSON.stringify(options.body);
  }

  if (isMockModeEnabled()) {
    const { handleMockRequest } = await import("@/mocks/adapter");
    return handleMockRequest({
      method,
      path,
      query: options.query,
      body: options.body,
      headers,
    });
  }

  try {
    return await fetch(buildUrl(path, options.query), {
      method,
      headers,
      body: bodyInit,
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new ApiError(0, {
      type: "about:blank",
      title: id.common.errorTitle,
      status: 0,
      detail: id.errors.network,
    });
  }
}

export async function authorizedFetch(
  path: string,
  options: RequestOptions = {},
): Promise<Response> {
  const transport = authTransport;
  const originalToken = transport.getAccessToken();
  let response = await executeFetch(path, options, originalToken);

  if (
    response.status === 401 &&
    options.auth !== false &&
    options.retryAuth !== false &&
    transport === authTransport
  ) {
    const currentToken = transport.getAccessToken();
    const refreshedToken =
      currentToken !== originalToken ? currentToken : await runSingleFlightRefresh();
    if (refreshedToken && transport === authTransport) {
      response = await executeFetch(path, options, refreshedToken);
    }
    if (response.status === 401 && transport === authTransport) {
      transport.onAuthFailure();
    }
  }

  if (!response.ok) {
    const retryAfterHeader = response.headers.get("Retry-After");
    const retryAfter = retryAfterHeader ? Number(retryAfterHeader) : undefined;
    const problem = await parseProblem(response);
    throw new ApiError(
      response.status,
      problem,
      Number.isFinite(retryAfter) ? retryAfter : undefined,
    );
  }

  return response;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await authorizedFetch(path, options);
  if (response.status === 204 || response.status === 202 || response.status === 201) {
    const text = await response.text();
    if (!text) {
      return undefined as T;
    }
    return JSON.parse(text) as T;
  }
  return (await response.json()) as T;
}

export const apiClient = {
  getHealth: (): Promise<Health> => apiRequest("/healthz", { auth: false }),
  getLlmHealth: (): Promise<LlmHealth> => apiRequest("/healthz/llm", { auth: false }),

  register: (data: RegisterRequest): Promise<TokenPair> =>
    apiRequest("/api/v1/auth/register", { method: "POST", body: data, auth: false }),
  login: (data: LoginRequest): Promise<TokenPair> =>
    apiRequest("/api/v1/auth/login", { method: "POST", body: data, auth: false }),
  refresh: (refreshToken: string): Promise<TokenPair> =>
    apiRequest("/api/v1/auth/refresh", {
      method: "POST",
      body: { refresh_token: refreshToken },
      auth: false,
    }),
  logout: (refreshToken: string): Promise<void> =>
    apiRequest("/api/v1/auth/logout", {
      method: "POST",
      body: { refresh_token: refreshToken },
      retryAuth: false,
    }),
  getMe: (): Promise<User> => apiRequest("/api/v1/auth/me"),
  deleteMe: (): Promise<void> => apiRequest("/api/v1/auth/me", { method: "DELETE" }),

  getProfile: (): Promise<Profile> => apiRequest("/api/v1/profile"),
  putProfile: (data: ProfileInput): Promise<Profile> =>
    apiRequest("/api/v1/profile", { method: "PUT", body: data }),

  listCourses: (mappableOnly = false): Promise<Course[]> =>
    apiRequest("/api/v1/courses", { query: { mappable_only: mappableOnly } }),
  getTranscript: (): Promise<TranscriptEntry[]> => apiRequest("/api/v1/transcript"),
  putTranscript: (entries: TranscriptEntryInput[]): Promise<TranscriptEntry[]> =>
    apiRequest("/api/v1/transcript", { method: "PUT", body: entries }),
  importTranscriptCsv: (file: File, dryRun = true): Promise<TranscriptImportResult> => {
    const form = new FormData();
    form.append("file", file);
    return apiRequest("/api/v1/transcript/import", {
      method: "POST",
      query: { dry_run: dryRun },
      body: form,
    });
  },

  createSession: (): Promise<SessionDetail> => apiRequest("/api/v1/sessions", { method: "POST" }),
  listSessions: (page = 1, pageSize = 20): Promise<SessionPage> =>
    apiRequest("/api/v1/sessions", { query: { page, page_size: pageSize } }),
  getSession: (sessionId: string): Promise<SessionDetail> =>
    apiRequest(`/api/v1/sessions/${sessionId}`),
  deleteSession: (sessionId: string): Promise<void> =>
    apiRequest(`/api/v1/sessions/${sessionId}`, { method: "DELETE" }),

  listRoadmaps: (page = 1, pageSize = 20): Promise<RoadmapPage> =>
    apiRequest("/api/v1/roadmaps", { query: { page, page_size: pageSize } }),
  getRoadmap: (roadmapId: string): Promise<RoadmapDetail> =>
    apiRequest(`/api/v1/roadmaps/${roadmapId}`),
  putRoadmapProgress: (roadmapId: string, nodeId: string, completed: boolean): Promise<void> =>
    apiRequest(`/api/v1/roadmaps/${roadmapId}/progress`, {
      method: "PUT",
      body: { node_id: nodeId, completed },
    }),

  listCareerPaths: (): Promise<CareerPath[]> => apiRequest("/api/v1/career-paths"),
  listCertifications: (query?: QueryParams): Promise<CertificationPage> =>
    apiRequest("/api/v1/certifications", { query }),
  listMaterials: (query?: QueryParams): Promise<MaterialPage> =>
    apiRequest("/api/v1/materials", { query }),

  createEvent: (event: EventInput): Promise<void> =>
    apiRequest("/api/v1/events", { method: "POST", body: event }),
  createFeedback: (feedback: FeedbackInput): Promise<void> =>
    apiRequest("/api/v1/feedback", { method: "POST", body: feedback }),
  createLinkReport: (entityType: "certification" | "material", entityId: string): Promise<void> =>
    apiRequest("/api/v1/link-reports", {
      method: "POST",
      body: { entity_type: entityType, entity_id: entityId },
    }),
};
