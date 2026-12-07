"use client";

import { isMockModeEnabled } from "@/lib/config";
import { id } from "@/lib/i18n/id";

export function SimulationBanner() {
  if (!isMockModeEnabled()) {
    return null;
  }

  return (
    <aside className="simulation-banner" role="status" aria-live="polite">
      <span className="simulation-banner__badge">{id.simulation.badge}</span>
      <span>{id.simulation.description}</span>
    </aside>
  );
}
