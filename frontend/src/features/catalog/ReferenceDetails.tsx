"use client";

import { useState } from "react";
import { AsyncState } from "@/components/AsyncState";
import { apiClient } from "@/lib/api/client";
import { id } from "@/lib/i18n/id";
import { safeCatalogUrl, type CatalogReference } from "./catalog-reference";

const copy = id.roadmap;

export function ReferenceDetails({ reference }: { reference: CatalogReference }) {
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(false);
  const [reportError, setReportError] = useState<unknown>();
  const [analyticsError, setAnalyticsError] = useState(false);
  const { item, kind } = reference;
  const url = kind === "course" ? undefined : safeCatalogUrl(item.url);

  async function report() {
    if (kind === "course" || !item.id) return;
    setReporting(true);
    setReportError(undefined);
    try {
      await apiClient.createLinkReport(kind, item.id);
      setReported(true);
    } catch (error) {
      setReportError(error);
    } finally {
      setReporting(false);
    }
  }

  function track() {
    setAnalyticsError(false);
    void apiClient
      .createEvent({
        event_type: "reference_click",
        payload: { entity_type: kind, code: item.code },
      })
      .catch(() => setAnalyticsError(true));
  }

  return (
    <>
      <dl className="roadmap-metadata">
        {kind === "course" ? (
          <div>
            <dt>{id.profile.semester}</dt>
            <dd>{item.semester}</dd>
          </div>
        ) : (
          <>
            {item.provider && (
              <div>
                <dt>{copy.provider}</dt>
                <dd>{item.provider}</dd>
              </div>
            )}
            {item.language && (
              <div>
                <dt>{copy.language}</dt>
                <dd>{item.language}</dd>
              </div>
            )}
            {item.level && (
              <div>
                <dt>{copy.level}</dt>
                <dd>{copy.levels[item.level]}</dd>
              </div>
            )}
            {item.cost_type && (
              <div>
                <dt>{copy.budget}</dt>
                <dd>{copy.cost[item.cost_type]}</dd>
              </div>
            )}
            {kind === "material" && item.format && (
              <div>
                <dt>{copy.format}</dt>
                <dd>{copy.formats[item.format]}</dd>
              </div>
            )}
            {kind === "material" && item.duration_minutes != null && (
              <div>
                <dt>{copy.duration}</dt>
                <dd>{copy.minutes(item.duration_minutes)}</dd>
              </div>
            )}
          </>
        )}
      </dl>
      {item.description && (
        <>
          <h3>{copy.objective}</h3>
          <p>{item.description}</p>
        </>
      )}
      {reference.kind !== "course" && (
        <p>
          {reference.item.status && `${id.catalog.status[reference.item.status]} · `}
          {reference.item.last_verified_at
            ? `${id.catalog.verified} ${reference.item.last_verified_at}`
            : id.catalog.unknown}
        </p>
      )}
      {kind !== "course" && (
        <>
          {url ? (
            <a className="btn" href={url} target="_blank" rel="noopener noreferrer" onClick={track}>
              {copy.resource}
            </a>
          ) : (
            <p>{copy.unsafeResource}</p>
          )}
          {item.id && !reported && (
            <button className="btn" disabled={reporting} onClick={() => void report()}>
              {reporting ? id.common.saving : copy.report}
            </button>
          )}
          <AsyncState loading={false} error={reportError}>
            {null}
          </AsyncState>
          {reported && <p role="status">{copy.reported}</p>}
          {analyticsError && <p role="status">{copy.analyticsError}</p>}
        </>
      )}
    </>
  );
}
