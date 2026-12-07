import type { Certification, Material } from "./types";

export const adminCatalogPath = "/api/v1/admin/catalog";
export type ManagedKind = "certification" | "material";
export type CatalogStatus = "active" | "needs_review" | "inactive";
type CatalogMetadata = { status?: CatalogStatus; last_verified_at?: string | null };
export type PublicCertification = Omit<Certification, "last_verified_at"> & CatalogMetadata;
export type PublicMaterial = Omit<Material, "last_verified_at"> &
  CatalogMetadata & { description?: string | null };

type InputFields = Required<
  Pick<
    Certification,
    "code" | "provider" | "level" | "cost_type" | "url" | "language" | "description"
  >
> & {
  last_verified_at: string | null;
  career_path_ids: string[];
  topic_tags: string[];
};

export type ManagedInput =
  | (InputFields & { name: string })
  | (InputFields & {
      title: string;
      format: NonNullable<Material["format"]>;
      duration_minutes: number | null;
    });
