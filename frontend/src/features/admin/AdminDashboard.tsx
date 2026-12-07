"use client";

import Link from "next/link";
import { useCallback, useState, type FormEvent } from "react";
import { AsyncState } from "@/components/AsyncState";
import { apiClient, type QueryParams } from "@/lib/api/client";
import type { OpsReport, TrendReport } from "@/lib/api/types";
import { id } from "@/lib/i18n/id";
import { useResource } from "@/lib/api/use-resource";
import { adminApi } from "./admin-api";

const copy = id.admin;
const numberFormat = new Intl.NumberFormat("id-ID");
const percentFormat = new Intl.NumberFormat("id-ID", {
  style: "percent",
  maximumFractionDigits: 2,
});
const moneyFormat = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 4 });
type Metric = [label: string, value?: number | string];
type Section = { title: string; rows: Metric[] };

const aboveThreshold = (count?: number) => typeof count === "number" && count >= 5;

function trendSections(trends: TrendReport): Section[] {
  const funnel = trends.funnel;
  return [
    {
      title: copy.popular,
      rows: (trends.top_career_paths ?? [])
        .filter((item) => aboveThreshold(item.sessions))
        .map((item) => [item.career_path_code ?? "—", item.sessions]),
    },
    {
      title: copy.weekly,
      rows: (trends.weekly_trend ?? [])
        .filter((item) => aboveThreshold(item.sessions))
        .map((item) => [`${item.week ?? "—"} · ${item.career_path_code ?? "—"}`, item.sessions]),
    },
    {
      title: copy.semesters,
      rows: (trends.semester_distribution ?? [])
        .filter((item) => aboveThreshold(item.users))
        .map((item) => [`${id.profile.semester} ${item.semester ?? "—"}`, item.users]),
    },
    {
      title: copy.courses,
      rows: (trends.top_courses_in_roadmaps ?? [])
        .filter((item) => aboveThreshold(item.count))
        .map((item) => [item.course_code ?? "—", item.count]),
    },
    {
      title: copy.clicks,
      rows: (trends.top_clicked_references ?? [])
        .filter((item) => aboveThreshold(item.clicks))
        .map((item) => [item.code ?? "—", item.clicks]),
    },
    {
      title: copy.funnel,
      rows: (
        [
          [copy.accounts, funnel?.login],
          [copy.started, funnel?.session_started],
          [copy.finished, funnel?.session_completed],
          [copy.views, funnel?.roadmap_viewed],
          [copy.clicked, funnel?.reference_clicked],
        ] satisfies [string, number | undefined][]
      ).filter(([, count]) => aboveThreshold(count)),
    },
  ];
}

function download(sections: Section[]) {
  function cell(value: string | number) {
    const text = String(value);
    const safe = typeof value === "string" && /^[\s=+@-]/.test(text) ? `'${text}` : text;
    return `"${safe.replaceAll('"', '""')}"`;
  }
  const rows = [
    ["Metrik", "Kategori", "Jumlah"],
    ...sections.flatMap(({ title, rows }) =>
      rows.flatMap(([label, value]) => (value === undefined ? [] : [[title, label, value]])),
    ),
  ];
  const file = new Blob([rows.map((row) => row.map(cell).join(",")).join("\r\n")], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = "learnflow-tren.csv";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Metrics({ title, rows }: Section) {
  const values = rows.flatMap(([, value]) => (typeof value === "number" ? [value] : []));
  const max = Math.max(0, ...values);
  return (
    <section className="panel">
      <h3>{title}</h3>
      {rows.length ? (
        <dl className="admin-metrics">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                {typeof value === "number"
                  ? numberFormat.format(value)
                  : (value ?? copy.unavailable)}
              </dd>
              {max > 0 && typeof value === "number" && (
                <meter aria-hidden="true" max={max} value={value} />
              )}
            </div>
          ))}
        </dl>
      ) : (
        <p>{copy.noTrends}</p>
      )}
    </section>
  );
}

function Trends() {
  const [query, setQuery] = useState<QueryParams>({});
  const [error, setError] = useState("");
  const load = useCallback(() => adminApi.trends(query), [query]);
  const resource = useResource(load);
  const paths = useResource(apiClient.listCareerPaths);
  const sections = resource.data ? trendSections(resource.data) : [];

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (field: string) => String(form.get(field) ?? "");
    const from = text("from");
    const to = text("to");
    if (from && to && from > to) {
      setError(copy.dates);
      return;
    }
    setError("");
    resource.retry();
    setQuery({ from, to, semester: text("semester"), career_path: text("career_path") });
  }

  return (
    <section className="page-stack">
      <header>
        <h2>{copy.trends}</h2>
        <p>
          {copy.privacy} {copy.filtering}
        </p>
      </header>
      <form className="panel" onSubmit={apply}>
        <fieldset className="form-grid">
          <label>
            {copy.from}
            <input name="from" type="date" />
          </label>
          <label>
            {copy.to}
            <input name="to" type="date" />
          </label>
          <label>
            {id.profile.semester}
            <input name="semester" type="number" min={1} max={8} />
          </label>
          <label>
            {id.catalog.career}
            <select name="career_path">
              <option value="">{id.catalog.all}</option>
              {paths.data?.map(
                ({ code, name }) =>
                  code && (
                    <option value={code} key={code}>
                      {name ?? code}
                    </option>
                  ),
              )}
            </select>
          </label>
        </fieldset>
        {!!paths.error && (
          <AsyncState loading={false} error={paths.error} onRetry={paths.retry}>
            {null}
          </AsyncState>
        )}
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn--primary">{id.catalog.apply}</button>
      </form>
      <AsyncState loading={resource.loading} error={resource.error} onRetry={resource.retry}>
        {sections.some(({ rows }) => rows.length) ? (
          <>
            <div className="roadmap-list">
              {sections.map((section) => (
                <Metrics key={section.title} {...section} />
              ))}
            </div>
            <button className="btn" onClick={() => download(sections)}>
              {copy.download}
            </button>
          </>
        ) : (
          <AsyncState loading={false} isEmpty emptyTitle={copy.noTrends} emptyDescription="">
            {null}
          </AsyncState>
        )}
        <div className="panel">
          <h3>{copy.satisfaction}</h3>
          <p>{copy.satisfactionMissing}</p>
        </div>
      </AsyncState>
    </section>
  );
}

function operationalSections(ops: OpsReport): Section[] {
  const rate = (value?: number) => (value === undefined ? undefined : percentFormat.format(value));
  const validLatency = (value?: number) =>
    value && value > 0 ? numberFormat.format(value) : undefined;
  return [
    {
      title: copy.ops,
      rows: [
        [copy.chatP95, validLatency(ops.latency_ms?.chat_turn_p95)],
        [copy.roadmapP95, validLatency(ops.latency_ms?.roadmap_p95)],
        [copy.errorRate, rate(ops.llm?.error_rate)],
        [copy.fallback, rate(ops.llm?.fallback_rate)],
        [copy.templates, rate(ops.llm?.template_roadmap_rate)],
        [copy.tokensIn, ops.usage?.tokens_in?.toLocaleString("id-ID")],
        [copy.tokensOut, ops.usage?.tokens_out?.toLocaleString("id-ID")],
        [
          copy.estCost,
          ops.usage?.estimated_cost_usd === undefined
            ? undefined
            : moneyFormat.format(ops.usage.estimated_cost_usd),
        ],
      ],
    },
    {
      title: copy.reports,
      rows: [
        [id.catalog.status.active, ops.links?.active],
        [id.catalog.status.needs_review, ops.links?.needs_review],
        [id.catalog.status.inactive, ops.links?.inactive],
      ],
    },
  ];
}

function Operations() {
  const resource = useResource(adminApi.ops);
  return (
    <section className="page-stack">
      <header>
        <h2>{copy.ops}</h2>
        <p>{copy.opsNote}</p>
      </header>
      <AsyncState loading={resource.loading} error={resource.error} onRetry={resource.retry}>
        {resource.data && (
          <div className="roadmap-list">
            {operationalSections(resource.data).map((section) => (
              <Metrics key={section.title} {...section} />
            ))}
          </div>
        )}
        <p>{copy.missingOps}</p>
      </AsyncState>
    </section>
  );
}

export function AdminDashboard() {
  return (
    <div className="page-stack">
      <h1>{copy.dashboard}</h1>
      <nav className="account-actions" aria-label={id.auth.admin}>
        <Link className="btn" href="/admin/catalog">
          {copy.manage}
        </Link>
        <Link className="btn" href="/admin/link-reports">
          {copy.reports}
        </Link>
      </nav>
      <Trends />
      <Operations />
    </div>
  );
}
