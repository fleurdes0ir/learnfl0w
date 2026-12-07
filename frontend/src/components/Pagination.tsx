"use client";

import { id } from "@/lib/i18n/id";

export function Pagination({
  page,
  hasNext,
  onPage,
}: {
  page: number;
  hasNext: boolean;
  onPage: (page: number) => void;
}) {
  if (page === 1 && !hasNext) return null;
  return (
    <nav className="account-actions" aria-label={id.roadmap.page(page)}>
      <button className="btn" disabled={page === 1} onClick={() => onPage(page - 1)}>
        {id.roadmap.previousPage}
      </button>
      <p>{id.roadmap.page(page)}</p>
      <button className="btn" disabled={!hasNext} onClick={() => onPage(page + 1)}>
        {id.roadmap.nextPage}
      </button>
    </nav>
  );
}
