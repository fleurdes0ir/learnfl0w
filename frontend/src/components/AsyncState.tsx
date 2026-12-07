"use client";

import type { ReactNode } from "react";
import { AlertIcon } from "@/components/Icons";
import { ApiError } from "@/lib/api/client";
import { id } from "@/lib/i18n/id";

export interface AsyncStateProps {
  loading: boolean;
  error?: unknown;
  isEmpty?: boolean;
  loadingText?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  onRetry?: () => void;
  children: ReactNode;
}

function resolveErrorMessage(error: unknown): {
  title: string;
  detail: string;
  fieldErrors: { field?: string; message?: string }[];
} {
  if (error instanceof ApiError) {
    return {
      title: error.problem.title || id.common.errorTitle,
      detail: error.problem.detail || id.errors.unknown,
      fieldErrors: error.problem.errors ?? [],
    };
  }
  if (error instanceof Error) {
    return {
      title: id.common.errorTitle,
      detail: error.message || id.errors.unknown,
      fieldErrors: [],
    };
  }
  if (typeof error === "string" && error.trim()) {
    return {
      title: id.common.errorTitle,
      detail: error,
      fieldErrors: [],
    };
  }
  return {
    title: id.common.errorTitle,
    detail: id.errors.unknown,
    fieldErrors: [],
  };
}

export function AsyncState({
  loading,
  error,
  isEmpty = false,
  loadingText = id.common.loading,
  emptyTitle = id.common.emptyTitle,
  emptyDescription = id.common.emptyDescription,
  emptyAction,
  onRetry,
  children,
}: AsyncStateProps) {
  if (loading) {
    return (
      <div className="state-card state-card--loading" role="status" aria-live="polite">
        <span className="spinner" aria-hidden="true" />
        <p className="state-card__body">{loadingText}</p>
      </div>
    );
  }

  if (error) {
    const resolved = resolveErrorMessage(error);
    return (
      <div className="state-card state-card--error" role="alert">
        <div className="state-card__header">
          <AlertIcon size={18} />
          <h2 className="state-card__title">{resolved.title}</h2>
        </div>
        <p className="state-card__body">{resolved.detail}</p>
        {resolved.fieldErrors.length > 0 && (
          <ul className="state-card__list">
            {resolved.fieldErrors.map((item, idx) => (
              <li key={`${item.field ?? "field"}-${idx}`}>
                {item.field ? `${item.field}: ` : ""}
                {item.message}
              </li>
            ))}
          </ul>
        )}
        {onRetry && (
          <div className="state-card__actions">
            <button type="button" className="btn" onClick={onRetry}>
              {id.common.retry}
            </button>
          </div>
        )}
      </div>
    );
  }

  if (isEmpty) {
    return (
      <div className="state-card state-card--empty" role="status">
        <h2 className="state-card__title">{emptyTitle}</h2>
        {emptyDescription && <p className="state-card__body">{emptyDescription}</p>}
        {emptyAction && <div className="state-card__actions">{emptyAction}</div>}
      </div>
    );
  }

  return <>{children}</>;
}
