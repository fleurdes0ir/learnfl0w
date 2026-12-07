import {
  adminCatalogPath,
  type CatalogStatus,
  type ManagedInput,
  type ManagedKind,
  type PublicCertification,
  type PublicMaterial,
} from "@/lib/api/catalog-contract";
import type { LinkReport, OpsReport, User } from "@/lib/api/types";
import { id } from "@/lib/i18n/id";
import type { MockRequestOptions } from "./adapter";
import { MOCK_CAREER_PATHS, MOCK_CERTIFICATIONS, MOCK_MATERIALS, MOCK_ROADMAP } from "./fixtures";
import { jsonResponse, problemResponse } from "./mock-response";

type Managed<T> = T & { career_path_ids?: string[]; topic_tags?: string[] };
type Row =
  | { kind: "material"; item: Managed<PublicMaterial> }
  | { kind: "certification"; item: Managed<PublicCertification> };

let rows: Row[] = [];
let reports: LinkReport[] = [];

export function resetMockCatalog() {
  const path = MOCK_CAREER_PATHS.find(({ code }) => code === MOCK_ROADMAP.content.career_path_code);
  const career_path_ids = path?.id ? [path.id] : [];
  rows = [
    ...MOCK_MATERIALS.map((item): Row => ({
      kind: "material",
      item: { ...item, status: "active", career_path_ids },
    })),
    ...MOCK_CERTIFICATIONS.map((item): Row => ({
      kind: "certification",
      item: { ...item, status: "active", career_path_ids },
    })),
  ];
  reports = [];
}

function summary(row: Row) {
  const { id, code, status } = row.item;
  return { id, code, status, name: row.kind === "material" ? row.item.title : row.item.name };
}

export function mockCatalog({ path, method, query, body }: MockRequestOptions, role: User["role"]) {
  const page = Number(query?.page ?? 1);
  const page_size = Number(query?.page_size ?? 20);
  const start = (page - 1) * page_size;
  const respond = (items: unknown[]) =>
    jsonResponse({
      page,
      page_size,
      total: items.length,
      items: items.slice(start, start + page_size),
    });
  if (path.startsWith("/api/v1/admin/") && role !== "admin") {
    return problemResponse(403, "Forbidden", id.errors.forbidden);
  }

  if (method === "GET" && (path === "/api/v1/materials" || path === "/api/v1/certifications")) {
    const kind = path.endsWith("materials") ? "material" : "certification";
    const career = MOCK_CAREER_PATHS.find(({ code }) => code === query?.career_path)?.id;
    const term = String(query?.q ?? "").toLowerCase();
    const matching = rows.filter((row) => {
      const { item } = row;
      if (row.kind !== kind || item.status !== "active") return false;
      if (query?.career_path && (!career || !item.career_path_ids?.includes(career))) return false;
      if (query?.cost_type && item.cost_type !== query.cost_type) return false;
      if (query?.level && item.level !== query.level) return false;
      if (
        row.kind === "material" &&
        ((query?.format && row.item.format !== query.format) ||
          (query?.language && row.item.language !== query.language))
      )
        return false;
      return `${summary(row).name ?? ""} ${item.description ?? ""}`.toLowerCase().includes(term);
    });
    return respond(matching.map(({ item }) => item));
  }

  if (path.startsWith(`${adminCatalogPath}/`)) {
    const [kind, itemId] = path.slice(adminCatalogPath.length + 1).split("/");
    if (kind !== "material" && kind !== "certification")
      return problemResponse(400, "Invalid type", id.errors.validation);
    if (method === "GET")
      return respond(
        rows
          .filter(
            (row) => row.kind === kind && (!query?.status || row.item.status === query.status),
          )
          .map(summary),
      );

    const existing = rows.find((row) => row.kind === kind && row.item.id === itemId);
    if (method === "DELETE" || method === "PUT") {
      if (!existing) return problemResponse(404, "Not Found", id.errors.notFound);
      if (method === "DELETE") {
        existing.item.status = "inactive";
        return jsonResponse(null);
      }
    }
    if (method === "POST" || method === "PUT") {
      const input = body as ManagedInput;
      if (
        !input?.code ||
        rows.some((row) => row.kind === kind && row !== existing && row.item.code === input.code)
      ) {
        return problemResponse(422, "Validation error", id.errors.validation);
      }
      const metadata = {
        id: existing?.item.id ?? crypto.randomUUID(),
        status: existing?.item.status ?? ("active" as CatalogStatus),
      };
      const row: Row | undefined =
        kind === "material" && "title" in input
          ? { kind, item: { ...input, ...metadata } }
          : kind === "certification" && "name" in input
            ? { kind, item: { ...input, ...metadata } }
            : undefined;
      if (!row) return problemResponse(422, "Validation error", id.errors.validation);
      rows = [row, ...rows.filter((candidate) => candidate !== existing)];
      return jsonResponse(summary(row));
    }
  }

  if (path === "/api/v1/link-reports" && method === "POST") {
    const input = body as { entity_type?: ManagedKind; entity_id?: string };
    const row = rows.find(
      (record) => record.kind === input?.entity_type && record.item.id === input.entity_id,
    );
    if (!row) return problemResponse(404, "Not Found", id.errors.notFound);
    const report: LinkReport = {
      id: crypto.randomUUID(),
      entity_type: row.kind,
      entity_id: row.item.id,
      entity_name: summary(row).name,
      status: "open",
      created_at: new Date().toISOString(),
    };
    reports.unshift(report);
    return jsonResponse(report, 201);
  }
  if (path === "/api/v1/admin/link-reports" && method === "GET")
    return jsonResponse(reports.slice(start, start + page_size));
  if (path === "/api/v1/admin/link-check" && method === "POST")
    return jsonResponse({ status: "accepted" });
  if (path === "/api/v1/admin/analytics/trends" && method === "GET") return jsonResponse({});
  if (path === "/api/v1/admin/analytics/ops" && method === "GET") {
    const counts = (status: CatalogStatus) =>
      rows.filter(({ item }) => item.status === status).length;
    const metrics: OpsReport = {
      links: {
        active: counts("active"),
        needs_review: counts("needs_review"),
        inactive: counts("inactive"),
      },
    };
    return jsonResponse(metrics);
  }
  return undefined;
}
