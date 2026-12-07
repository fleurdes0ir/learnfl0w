"use client";

import Link from "next/link";
import { useCallback } from "react";
import { AsyncState } from "@/components/AsyncState";
import { apiClient } from "@/lib/api/client";
import { useResource } from "@/lib/api/use-resource";
import { id } from "@/lib/i18n/id";

export function RoadmapHandoff({ roadmapId }: { roadmapId: string }) {
  const load = useCallback(() => apiClient.getRoadmap(roadmapId), [roadmapId]);
  const roadmap = useResource(load);

  return (
    <section className="panel page-stack">
      <h1>{id.dashboard.roadmap}</h1>
      <AsyncState loading={roadmap.loading} error={roadmap.error} onRetry={roadmap.retry}>
        {roadmap.data && (
          <>
            <strong>{roadmap.data.content.career_path_code}</strong>
            <p>{roadmap.data.content.summary}</p>
            {roadmap.data.source === "ai" && <p>{id.aiLabel}</p>}
            <p>{id.chat.viewerPending}</p>
          </>
        )}
      </AsyncState>
      <Link href="/chat" className="btn">
        {id.dashboard.consultation}
      </Link>
    </section>
  );
}
