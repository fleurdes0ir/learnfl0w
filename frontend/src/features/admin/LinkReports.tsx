"use client";

import { useCallback, useState } from "react";
import { AsyncState } from "@/components/AsyncState";
import { Pagination } from "@/components/Pagination";
import { id } from "@/lib/i18n/id";
import { useResource } from "@/lib/api/use-resource";
import { adminApi } from "./admin-api";

const copy = id.admin;
const pageSize = 20;

export function LinkReports() {
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState(false);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<unknown>();
  const load = useCallback(() => adminApi.reports(page, pageSize), [page]);
  const reports = useResource(load);

  async function check() {
    setPending(true);
    setChecked(false);
    setError(undefined);
    try {
      await adminApi.checkLinks();
      setChecked(true);
    } catch (failure) {
      setError(failure);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="page-stack">
      <header>
        <h1>{copy.reports}</h1>
        <p>{copy.reportReadOnly}</p>
      </header>
      <div className="account-actions">
        <button className="btn" disabled={pending} onClick={() => void check()}>
          {pending ? id.common.loading : copy.checkLinks}
        </button>
        <button className="btn" onClick={reports.retry}>
          {id.common.retry}
        </button>
      </div>
      <AsyncState loading={false} error={error}>
        {null}
      </AsyncState>
      {checked && <p role="status">{copy.checkQueued}</p>}
      <AsyncState
        loading={reports.loading}
        error={reports.error}
        onRetry={reports.retry}
        isEmpty={reports.data?.length === 0 && page === 1}
        emptyTitle={copy.noReports}
        emptyDescription=""
      >
        <ul className="roadmap-list">
          {reports.data?.map((report) => (
            <li className="panel" key={report.id}>
              <h2>{report.entity_name ?? report.entity_id}</h2>
              <p>
                {report.entity_type === "material" || report.entity_type === "certification"
                  ? id.roadmap.types[report.entity_type]
                  : "—"}
              </p>
              <p>
                {report.status ? copy[report.status] : copy.unavailable}{" "}
                {report.created_at?.slice(0, 10)}
              </p>
            </li>
          ))}
        </ul>
        <Pagination
          page={page}
          hasNext={reports.data?.length === pageSize}
          onPage={(next) => {
            reports.retry();
            setPage(next);
          }}
        />
      </AsyncState>
    </div>
  );
}
