"use client";

import { useCallback, useState, type FormEvent } from "react";
import { AsyncState } from "@/components/AsyncState";
import { Pagination } from "@/components/Pagination";
import { loadReference, safeCatalogUrl } from "@/features/catalog/catalog-reference";
import { apiClient } from "@/lib/api/client";
import type { CatalogStatus, ManagedInput, ManagedKind } from "@/lib/api/catalog-contract";
import type { CatalogItem, CostType, Level, Material } from "@/lib/api/types";
import { id } from "@/lib/i18n/id";
import { useResource } from "@/lib/api/use-resource";
import { adminApi } from "./admin-api";

const copy = id.admin;
const labels = id.roadmap;
const pageSize = 20;

function selectValue<T extends string>(
  form: FormData,
  key: string,
  options: Record<T, string>,
): T | undefined {
  const value = form.get(key);
  return Object.keys(options).find((option): option is T => option === value);
}

function AdminEditor({
  kind,
  row,
  onSaved,
  onCancel,
}: {
  kind: ManagedKind;
  row?: CatalogItem;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const load = useCallback(
    () => (row?.code ? loadReference({ type: kind, ref_id: row.code }) : Promise.resolve(null)),
    [kind, row],
  );
  const current = useResource(load);
  const paths = useResource(apiClient.listCareerPaths);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>();
  const reference = current.data;
  const existing = reference?.item;
  const material = reference?.kind === "material" ? reference.item : undefined;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (row && (!row.id || !form.has("replace"))) return;
    const text = (field: string) => String(form.get(field) ?? "").trim();
    const url = safeCatalogUrl(text("url"));
    const level = selectValue<Level>(form, "level", labels.levels);
    const cost = selectValue<CostType>(form, "cost", labels.cost);
    const format = selectValue<NonNullable<Material["format"]>>(form, "format", labels.formats);
    if (!url) {
      setError(copy.validUrl);
      return;
    }
    if (
      !level ||
      !cost ||
      (kind === "material" && !format) ||
      !text("code") ||
      !text("name") ||
      !text("provider") ||
      !text("description")
    ) {
      setError(id.errors.validation);
      return;
    }
    const shared = {
      code: text("code"),
      provider: text("provider"),
      level,
      cost_type: cost,
      url,
      language: text("language"),
      description: text("description"),
      last_verified_at: text("verified") || null,
      topic_tags: text("tags")
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
      career_path_ids: form
        .getAll("paths")
        .filter((value): value is string => typeof value === "string"),
    };
    const input: ManagedInput =
      format && kind === "material"
        ? {
            ...shared,
            title: text("name"),
            format,
            duration_minutes: text("duration") ? Number(text("duration")) : null,
          }
        : { ...shared, name: text("name") };

    setSaving(true);
    setError(undefined);
    try {
      await adminApi.save(kind, input, row?.id);
      onSaved();
    } catch (error) {
      setError(error);
    } finally {
      setSaving(false);
    }
  }

  const rowName = typeof row?.name === "string" ? row.name : "";
  const name = reference?.kind === "material" ? reference.item.title : reference?.item.name;

  return (
    <section className="panel">
      <h2>{row ? copy.edit : copy.add}</h2>
      {row && <p>{copy.replaceHint}</p>}
      <AsyncState loading={current.loading} error={current.error} onRetry={current.retry}>
        <form onSubmit={(event) => void submit(event)}>
          <fieldset
            className="form-grid"
            disabled={saving || paths.loading || Boolean(paths.error)}
          >
            <label>
              {copy.code}
              <input
                name="code"
                required
                maxLength={50}
                defaultValue={existing?.code ?? row?.code}
              />
            </label>
            <label>
              {copy.name}
              <input name="name" required maxLength={255} defaultValue={name || rowName} />
            </label>
            <label>
              {labels.provider}
              <input
                name="provider"
                required
                maxLength={255}
                defaultValue={reference?.kind !== "course" ? reference?.item.provider : undefined}
              />
            </label>
            <label>
              {labels.language}
              <input
                name="language"
                required
                maxLength={10}
                defaultValue={reference?.kind !== "course" ? reference?.item.language : undefined}
              />
            </label>
            <label>
              {labels.level}
              <select
                name="level"
                required
                defaultValue={reference?.kind !== "course" ? (reference?.item.level ?? "") : ""}
              >
                <option value="">—</option>
                {Object.entries(labels.levels).map(([key, value]) => (
                  <option key={key} value={key}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {labels.budget}
              <select
                name="cost"
                required
                defaultValue={reference?.kind !== "course" ? (reference?.item.cost_type ?? "") : ""}
              >
                <option value="">—</option>
                {Object.entries(labels.cost).map(([key, value]) => (
                  <option key={key} value={key}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {copy.url}
              <input
                name="url"
                required
                type="url"
                defaultValue={reference?.kind !== "course" ? reference?.item.url : undefined}
              />
            </label>
            <label>
              {id.catalog.verified}
              <input
                name="verified"
                type="date"
                defaultValue={
                  reference?.kind !== "course" ? (reference?.item.last_verified_at ?? "") : ""
                }
              />
            </label>
            {kind === "material" && (
              <>
                <label>
                  {labels.format}
                  <select name="format" required defaultValue={material?.format ?? ""}>
                    <option value="">—</option>
                    {Object.entries(labels.formats).map(([key, value]) => (
                      <option key={key} value={key}>
                        {value}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {labels.duration} (menit)
                  <input
                    name="duration"
                    type="number"
                    min={1}
                    defaultValue={material?.duration_minutes ?? undefined}
                  />
                </label>
              </>
            )}
            <label>
              {copy.description}
              <textarea
                name="description"
                required
                rows={3}
                defaultValue={existing?.description ?? ""}
              />
            </label>
            <label>
              {copy.tags}
              <input name="tags" />
            </label>
            <fieldset className="catalog-paths">
              <legend>{copy.paths}</legend>
              {paths.data?.length ? (
                paths.data.map(
                  ({ id, name }) =>
                    id && (
                      <label className="checkbox-row" key={id}>
                        <input type="checkbox" name="paths" value={id} />
                        {name}
                      </label>
                    ),
                )
              ) : (
                <p>{copy.noPaths}</p>
              )}
            </fieldset>
            {row && (
              <label className="checkbox-row">
                <input name="replace" type="checkbox" required />
                {copy.confirmReplace}
              </label>
            )}
          </fieldset>
          <AsyncState loading={paths.loading} error={paths.error} onRetry={paths.retry}>
            {null}
          </AsyncState>
          <AsyncState loading={false} error={error}>
            {null}
          </AsyncState>
          <button
            className="btn btn--primary"
            disabled={saving || paths.loading || Boolean(paths.error)}
          >
            {saving ? id.common.saving : id.common.save}
          </button>
          <button className="btn" type="button" disabled={saving} onClick={onCancel}>
            {id.common.cancel}
          </button>
        </form>
      </AsyncState>
    </section>
  );
}

function Items({ kind }: { kind: ManagedKind }) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<CatalogStatus>();
  const [editor, setEditor] = useState<CatalogItem | "new">();
  const [confirm, setConfirm] = useState<string>();
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<unknown>();
  const load = useCallback(
    () => adminApi.list(kind, { status, page, page_size: pageSize }),
    [kind, page, status],
  );
  const list = useResource(load);

  function refresh() {
    list.retry();
    setPage(1);
    setSaved(true);
  }

  async function deactivate(itemId: string) {
    setPending(true);
    setError(undefined);
    try {
      await adminApi.deactivate(kind, itemId);
      setConfirm(undefined);
      refresh();
    } catch (failure) {
      setError(failure);
    } finally {
      setPending(false);
    }
  }

  if (editor)
    return (
      <AdminEditor
        kind={kind}
        row={editor === "new" ? undefined : editor}
        onSaved={() => {
          setEditor(undefined);
          refresh();
        }}
        onCancel={() => setEditor(undefined)}
      />
    );

  return (
    <>
      <div className="panel account-actions">
        <label>
          {copy.status}
          <select
            value={status ?? ""}
            onChange={(event) => {
              const value = event.target.value;
              list.retry();
              setPage(1);
              setStatus(
                value === "active" || value === "needs_review" || value === "inactive"
                  ? value
                  : undefined,
              );
            }}
          >
            <option value="">{id.catalog.all}</option>
            {Object.entries(id.catalog.status).map(([key, value]) => (
              <option key={key} value={key}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <button
          className="btn btn--primary"
          disabled={pending}
          onClick={() => {
            setSaved(false);
            setEditor("new");
          }}
        >
          {copy.add}
        </button>
      </div>
      {saved && <p role="status">{copy.saved}</p>}
      <AsyncState loading={false} error={error}>
        {null}
      </AsyncState>
      <AsyncState
        loading={list.loading}
        error={list.error}
        onRetry={list.retry}
        isEmpty={list.data?.items?.length === 0 && page === 1}
      >
        <ul className="roadmap-list">
          {list.data?.items?.map(
            (row) =>
              row.id && (
                <li className="panel" key={row.id}>
                  <h2>{typeof row.name === "string" ? row.name : row.code}</h2>
                  <p>
                    {row.code} {row.status && ` · ${id.catalog.status[row.status]}`}
                  </p>
                  {row.status !== "inactive" && (
                    <>
                      <button
                        className="btn"
                        disabled={pending}
                        onClick={() => {
                          setSaved(false);
                          setEditor(row);
                        }}
                      >
                        {copy.edit}
                      </button>
                      {confirm === row.id && <p>{copy.confirmDeactivate}</p>}
                      <button
                        className="btn btn--danger"
                        disabled={pending}
                        onClick={() => {
                          if (row.id && confirm === row.id) void deactivate(row.id);
                          else setConfirm(row.id);
                        }}
                      >
                        {copy.deactivate}
                      </button>
                      {confirm === row.id && (
                        <button
                          className="btn"
                          disabled={pending}
                          onClick={() => setConfirm(undefined)}
                        >
                          {id.common.cancel}
                        </button>
                      )}
                    </>
                  )}
                  {row.status === "inactive" && (
                    <button
                      className="btn"
                      disabled={pending}
                      onClick={() => {
                        setSaved(false);
                        setEditor(row);
                      }}
                    >
                      {copy.edit}
                    </button>
                  )}
                </li>
              ),
          )}
        </ul>
        <Pagination
          page={page}
          hasNext={(list.data?.total ?? 0) > page * pageSize}
          onPage={(next) => {
            list.retry();
            setPage(next);
          }}
        />
      </AsyncState>
    </>
  );
}

export function AdminCatalog() {
  const [kind, setKind] = useState<ManagedKind>("material");
  return (
    <div className="page-stack">
      <h1>{copy.manage}</h1>
      <p>{copy.unsupportedCatalog}</p>
      <div className="account-actions" role="group" aria-label={id.catalog.type}>
        {(["material", "certification"] as const).map((value) => (
          <button
            className="btn"
            key={value}
            aria-pressed={kind === value}
            onClick={() => setKind(value)}
          >
            {labels.types[value]}
          </button>
        ))}
      </div>
      <Items key={kind} kind={kind} />
    </div>
  );
}
