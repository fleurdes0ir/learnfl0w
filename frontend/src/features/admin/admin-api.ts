import { apiRequest, type QueryParams } from "@/lib/api/client";
import { adminCatalogPath, type ManagedInput, type ManagedKind } from "@/lib/api/catalog-contract";
import type { CatalogItemPage, LinkReport, OpsReport, TrendReport } from "@/lib/api/types";

const itemPath = (kind: ManagedKind, itemId?: string) =>
  `${adminCatalogPath}/${kind}${itemId ? `/${encodeURIComponent(itemId)}` : ""}`;

export const adminApi = {
  list: (kind: ManagedKind, query: QueryParams) =>
    apiRequest<CatalogItemPage>(itemPath(kind), { query }),
  save: (kind: ManagedKind, body: ManagedInput, itemId?: string) =>
    apiRequest<unknown>(itemPath(kind, itemId), { method: itemId ? "PUT" : "POST", body }),
  deactivate: (kind: ManagedKind, itemId: string) =>
    apiRequest<unknown>(itemPath(kind, itemId), { method: "DELETE" }),
  reports: (page: number, pageSize: number) =>
    apiRequest<LinkReport[]>("/api/v1/admin/link-reports", {
      query: { page, page_size: pageSize },
    }),
  checkLinks: () => apiRequest<unknown>("/api/v1/admin/link-check", { method: "POST" }),
  trends: (query: QueryParams) =>
    apiRequest<TrendReport>("/api/v1/admin/analytics/trends", { query }),
  ops: () => apiRequest<OpsReport>("/api/v1/admin/analytics/ops"),
};
