"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect } from "react";
import { AsyncState } from "@/components/AsyncState";
import { useAuth } from "@/features/auth/auth-store";
import { isProfileComplete, loadProfile } from "@/features/profile/profile-api";
import { roadmapProgress } from "@/features/roadmap/progress";
import { apiClient } from "@/lib/api/client";
import type { RoadmapSummary } from "@/lib/api/types";
import { useResource } from "@/lib/api/use-resource";
import { id } from "@/lib/i18n/id";

const copy = id.dashboard;
const formatDate = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" });

async function loadRoadmaps() {
  const page = await apiClient.listRoadmaps(1, 5);
  return page.items ?? [];
}

function ActiveRoadmap({ roadmapId, latest }: { roadmapId: string; latest: RoadmapSummary }) {
  const load = useCallback(() => apiClient.getRoadmap(roadmapId), [roadmapId]);
  const { data, loading, error, retry } = useResource(load);
  const { complete, total } = roadmapProgress(data?.content.nodes ?? [], data?.completed_node_ids);

  return (
    <div className="dashboard-grid" id="roadmap">
      <section className="panel">
        <h2>{copy.roadmap}</h2>
        <p>
          <Link href={`/roadmaps/${encodeURIComponent(roadmapId)}`}>
            <strong>{latest.career_path_code}</strong>
          </Link>{" "}
          · v{latest.version}
        </p>
        {data?.content.summary && <p>{data.content.summary}</p>}
        {latest.source === "ai" && <p>{id.aiLabel}</p>}
      </section>
      <section className="panel">
        <h2>{copy.progress}</h2>
        <AsyncState loading={loading} error={error} onRetry={retry}>
          {total > 0 ? (
            <>
              <progress aria-label={copy.progress} max={total} value={complete.size} />
              <p>{copy.nodes(complete.size, total)}</p>
            </>
          ) : (
            <p>{copy.noProgress}</p>
          )}
        </AsyncState>
      </section>
    </div>
  );
}

function RoadmapOverview() {
  const { data, loading, error, retry } = useResource(loadRoadmaps);
  const latest = data?.[0];
  return (
    <AsyncState loading={loading} error={error} onRetry={retry}>
      {latest?.id ? (
        <ActiveRoadmap key={latest.id} roadmapId={latest.id} latest={latest} />
      ) : (
        <div className="dashboard-grid" id="roadmap">
          <section className="panel">
            <h2>{copy.roadmap}</h2>
            <p>{copy.noRoadmap}</p>
          </section>
          <section className="panel">
            <h2>{copy.progress}</h2>
            <p>{copy.noProgress}</p>
          </section>
        </div>
      )}
      <section className="panel">
        <h2>{copy.activity}</h2>
        {data?.length ? (
          <ul className="activity-list">
            {data.map((roadmap) => (
              <li key={roadmap.id}>
                {copy.created(roadmap.career_path_code ?? "—")}
                {roadmap.created_at && (
                  <time dateTime={roadmap.created_at}>
                    {formatDate.format(new Date(roadmap.created_at))}
                  </time>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p>{copy.noActivity}</p>
        )}
      </section>
    </AsyncState>
  );
}

function StudentDashboard({ email }: { email: string }) {
  const router = useRouter();
  const { data, loading, error, retry } = useResource(loadProfile);
  const complete = isProfileComplete(data);
  useEffect(() => {
    if (data !== undefined && !loading && !complete) router.replace("/onboarding");
  }, [complete, data, loading, router]);

  return (
    <AsyncState
      loading={loading || (data !== undefined && !complete)}
      error={error}
      onRetry={retry}
    >
      <div className="page-stack">
        <header>
          <h1>{copy.welcome(data?.display_name || email)}</h1>
          <p>{copy.title}</p>
        </header>
        <section className="panel profile-status">
          <div>
            <h2>{copy.profile}</h2>
            <p>{copy.complete}</p>
            <progress aria-label={copy.profile} max={1} value={1} />
          </div>
          <Link href="/profile" className="btn">
            {id.profile.title}
          </Link>
        </section>
        <section className="panel consultation" id="konsultasi">
          <h2>{copy.consultation}</h2>
          <p>{copy.consultationBody}</p>
          <Link href="/chat" className="btn btn--primary">
            {copy.start}
          </Link>
        </section>
        <RoadmapOverview />
      </div>
    </AsyncState>
  );
}

export function Dashboard() {
  const session = useAuth();
  if (session.status !== "authenticated") return null;
  if (session.user.role === "admin") {
    return (
      <section className="panel">
        <h1>{id.appName}</h1>
        <p>{copy.adminBody}</p>
        <Link className="btn" href="/admin">
          {id.auth.admin}
        </Link>
      </section>
    );
  }
  return <StudentDashboard email={session.user.email} />;
}
