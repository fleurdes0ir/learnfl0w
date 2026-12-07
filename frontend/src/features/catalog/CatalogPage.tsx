"use client";

import { useCallback, useState, type FormEvent } from "react";
import { AsyncState } from "@/components/AsyncState";
import { Pagination } from "@/components/Pagination";
import { apiClient } from "@/lib/api/client";
import { useResource } from "@/lib/api/use-resource";
import { id } from "@/lib/i18n/id";
import type { CatalogReference } from "./catalog-reference";
import { ReferenceDetails } from "./ReferenceDetails";

const copy = id.catalog;
const labels = id.roadmap;
const kinds = ["course", "material", "certification"] as const;
const pageSize = 12;
type Kind = (typeof kinds)[number];
type Filters = {
  q: string;
  career_path: string;
  cost_type: string;
  level: string;
  format: string;
  language: string;
  mappable: boolean;
};
const defaults: Filters = {
  q: "",
  career_path: "",
  cost_type: "",
  level: "",
  format: "",
  language: "",
  mappable: false,
};

async function search(
  kind: Kind,
  filters: Filters,
  page: number,
): Promise<{ items: CatalogReference[]; total: number }> {
  if (kind === "course") {
    const q = filters.q.toLocaleLowerCase("id-ID");
    const courses = (await apiClient.listCourses(filters.mappable)).filter((course) =>
      `${course.code} ${course.name} ${course.description ?? ""}`
        .toLocaleLowerCase("id-ID")
        .includes(q),
    );
    return {
      total: courses.length,
      items: courses.slice((page - 1) * pageSize, page * pageSize).map((item) => ({ kind, item })),
    };
  }

  const { q, career_path, cost_type, level, format, language } = filters;
  const query = { q, career_path, cost_type, level, page, page_size: pageSize };
  if (kind === "material") {
    const result = await apiClient.listMaterials({ ...query, format, language });
    return {
      total: result.total ?? 0,
      items: (result.items ?? []).map((item) => ({ kind, item })),
    };
  }
  const result = await apiClient.listCertifications(query);
  return { total: result.total ?? 0, items: (result.items ?? []).map((item) => ({ kind, item })) };
}

function FilterSelect({
  name,
  label,
  options,
}: {
  name: string;
  label: string;
  options: Record<string, string>;
}) {
  return (
    <label>
      {label}
      <select name={name}>
        <option value="">{copy.all}</option>
        {Object.entries(options).map(([value, title]) => (
          <option key={value} value={value}>
            {title}
          </option>
        ))}
      </select>
    </label>
  );
}

function Results({ kind }: { kind: Kind }) {
  const [filters, setFilters] = useState(defaults);
  const [page, setPage] = useState(1);
  const load = useCallback(() => search(kind, filters, page), [kind, filters, page]);
  const resource = useResource(load);
  const paths = useResource(apiClient.listCareerPaths);
  const pathsByCode = Object.fromEntries(
    (paths.data ?? []).flatMap(({ code, name }) => (code && name ? [[code, name]] : [])),
  );

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (field: string) => String(form.get(field) ?? "").trim();
    resource.retry();
    setPage(1);
    setFilters({
      q: text("q"),
      career_path: text("career_path"),
      cost_type: text("cost_type"),
      level: text("level"),
      format: text("format"),
      language: text("language"),
      mappable: form.has("mappable"),
    });
  }

  return (
    <>
      <form className="panel" onSubmit={apply}>
        <fieldset className="form-grid">
          <label>
            {copy.search}
            <input name="q" type="search" />
          </label>
          {kind === "course" ? (
            <label className="checkbox-row">
              <input name="mappable" type="checkbox" />
              {copy.mappable}
            </label>
          ) : (
            <>
              <FilterSelect name="career_path" label={copy.career} options={pathsByCode} />
              <FilterSelect name="cost_type" label={labels.budget} options={labels.cost} />
              <FilterSelect name="level" label={labels.level} options={labels.levels} />
              {kind === "material" && (
                <>
                  <FilterSelect name="format" label={labels.format} options={labels.formats} />
                  <label>
                    {labels.language}
                    <input name="language" maxLength={10} placeholder="id, en" />
                  </label>
                </>
              )}
            </>
          )}
        </fieldset>
        {kind !== "course" && !!paths.error && (
          <AsyncState loading={false} error={paths.error} onRetry={paths.retry}>
            {null}
          </AsyncState>
        )}
        <button className="btn btn--primary">{copy.apply}</button>
      </form>
      <AsyncState
        loading={resource.loading}
        error={resource.error}
        onRetry={resource.retry}
        isEmpty={resource.data?.items.length === 0 && page === 1}
        emptyTitle={copy.empty}
        emptyDescription=""
      >
        <ul className="roadmap-list">
          {resource.data?.items.map((reference) => {
            const name = reference.kind === "material" ? reference.item.title : reference.item.name;
            return (
              <li className="panel" key={reference.item.id ?? reference.item.code}>
                <h2>{name}</h2>
                <p>{reference.item.code}</p>
                <details>
                  <summary>{copy.details}</summary>
                  <ReferenceDetails reference={reference} />
                </details>
              </li>
            );
          })}
        </ul>
        <Pagination
          page={page}
          hasNext={(resource.data?.total ?? 0) > pageSize * page}
          onPage={(next) => {
            resource.retry();
            setPage(next);
          }}
        />
      </AsyncState>
    </>
  );
}

export function CatalogPage() {
  const [kind, setKind] = useState<Kind>("course");
  return (
    <div className="page-stack">
      <h1>{copy.title}</h1>
      <div className="account-actions" role="group" aria-label={copy.type}>
        {kinds.map((value) => (
          <button
            key={value}
            aria-pressed={kind === value}
            className={kind === value ? "btn btn--primary" : "btn"}
            onClick={() => setKind(value)}
          >
            {labels.types[value]}
          </button>
        ))}
      </div>
      <Results key={kind} kind={kind} />
    </div>
  );
}
