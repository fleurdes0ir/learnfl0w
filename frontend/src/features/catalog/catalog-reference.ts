import { apiClient } from "@/lib/api/client";
import type { Course, RoadmapNode } from "@/lib/api/types";
import type { PublicCertification, PublicMaterial } from "@/lib/api/catalog-contract";

export type CatalogReference =
  | { kind: "course"; item: Course }
  | { kind: "material"; item: PublicMaterial }
  | { kind: "certification"; item: PublicCertification };

async function findByCode<T extends { code?: string }>(
  code: string,
  load: (page: number) => Promise<{ items?: T[]; total?: number }>,
) {
  const pageSize = 100;
  for (let page = 1; ; page++) {
    const { items = [], total } = await load(page);
    const match = items.find((item) => item.code === code);
    if (match || items.length < pageSize || (total !== undefined && page * pageSize >= total))
      return match;
  }
}

export async function loadReference(
  node: Pick<RoadmapNode, "type" | "ref_id">,
): Promise<CatalogReference | null> {
  if (!node.ref_id) return null;
  if (node.type === "course") {
    const item = (await apiClient.listCourses()).find(({ code }) => code === node.ref_id);
    return item ? { kind: "course", item } : null;
  }
  if (node.type === "certification") {
    const item = await findByCode(node.ref_id, (page) =>
      apiClient.listCertifications({ page, page_size: 100 }),
    );
    return item ? { kind: "certification", item } : null;
  }
  const item = await findByCode<PublicMaterial>(node.ref_id, (page) =>
    apiClient.listMaterials({ page, page_size: 100 }),
  );
  return item ? { kind: "material", item } : null;
}

export function safeCatalogUrl(value?: string) {
  if (!value || !/^https?:\/\//i.test(value) || /[\u0000-\u0020\u007f\\]/.test(value))
    return undefined;
  try {
    const url = new URL(value);
    if (!url.hostname || url.username || url.password) return undefined;
    return url.href;
  } catch {
    return undefined;
  }
}
