"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect } from "react";
import { AsyncState } from "@/components/AsyncState";
import {
  ArrowRightIcon,
  CheckCircleIcon,
  CircleIcon,
  PlayCircleIcon,
  SparklesIcon,
} from "@/components/Icons";
import { useAuth } from "@/features/auth/auth-store";
import { conversationApi } from "@/features/chat/conversation-api";
import { isProfileComplete, loadProfile } from "@/features/profile/profile-api";
import { roadmapProgress } from "@/features/roadmap/progress";
import { apiClient } from "@/lib/api/client";
import type { Profile, RoadmapDetail, RoadmapSummary } from "@/lib/api/types";
import { useResource } from "@/lib/api/use-resource";
import { id } from "@/lib/i18n/id";

const copy = id.dashboard;
const formatDate = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" });

async function loadDashboardExtras() {
  const [roadmapsPage, transcript, sessions, careerPaths] = await Promise.all([
    apiClient.listRoadmaps(1, 5),
    apiClient.getTranscript().catch(() => []),
    conversationApi.list().catch(() => []),
    apiClient.listCareerPaths().catch(() => []),
  ]);
  const roadmaps = roadmapsPage.items ?? [];
  const latestSummary = roadmaps[0];
  let latestDetail: RoadmapDetail | null = null;
  if (latestSummary?.id) {
    latestDetail = await apiClient.getRoadmap(latestSummary.id).catch(() => null);
  }
  return { roadmaps, latestDetail, transcript, sessions, careerPaths };
}

function StagePreview({ detail }: { detail: RoadmapDetail }) {
  const complete = new Set(detail.completed_node_ids ?? []);
  const stages = [...detail.content.stages].sort((a, b) => a.order - b.order);

  return (
    <ul className="stage-preview-list">
      {stages.slice(0, 4).map((stage) => {
        const members = detail.content.nodes.filter((n) => n.stage_id === stage.id);
        const doneCount = members.filter(
          (n) => complete.has(n.id) || (n.type === "course" && n.status === "completed"),
        ).length;
        const isDone = members.length > 0 && doneCount === members.length;
        const isActive = !isDone && doneCount > 0;
        return (
          <li
            key={stage.id}
            className={`stage-preview-item${isActive ? " stage-preview-item--active" : ""}`}
          >
            <div className="stage-preview-item__left">
              {isDone ? (
                <CheckCircleIcon size={16} style={{ color: "var(--teal)", flexShrink: 0 }} />
              ) : isActive ? (
                <PlayCircleIcon size={16} style={{ color: "var(--primary)", flexShrink: 0 }} />
              ) : (
                <CircleIcon size={16} style={{ color: "var(--text-subtle)", flexShrink: 0 }} />
              )}
              <span className="stage-preview-item__title">
                {stage.order}. {stage.title}
              </span>
            </div>
            <span
              className={`pill tabular-nums ${
                isDone ? "pill--success" : isActive ? "pill--primary" : "pill--neutral"
              }`}
            >
              {isDone
                ? id.roadmap.status.completed
                : copy.stagesOverview(doneCount, members.length)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function StudentDashboard({ email }: { email: string }) {
  const router = useRouter();
  const profileRes = useResource(loadProfile);
  const extrasRes = useResource(useCallback(() => loadDashboardExtras(), []));
  const profile = profileRes.data;
  const complete = isProfileComplete(profile);

  useEffect(() => {
    if (profile !== undefined && !profileRes.loading && !complete) {
      router.replace("/onboarding");
    }
  }, [complete, profile, profileRes.loading, router]);

  return (
    <AsyncState
      loading={profileRes.loading || (profile !== undefined && !complete)}
      error={profileRes.error}
      onRetry={profileRes.retry}
    >
      {profile && (
        <DashboardContent
          email={email}
          profile={profile}
          extras={extrasRes.data}
          extrasLoading={extrasRes.loading}
          extrasError={extrasRes.error}
          onRetryExtras={extrasRes.retry}
        />
      )}
    </AsyncState>
  );
}

function DashboardContent({
  email,
  profile,
  extras,
  extrasLoading,
  extrasError,
  onRetryExtras,
}: {
  email: string;
  profile: Profile;
  extras:
    | {
        roadmaps: RoadmapSummary[];
        latestDetail: RoadmapDetail | null;
        transcript: { id?: string; course_name?: string; grade_letter: string }[];
        sessions: {
          id: string;
          status: "active" | "completed" | "abandoned";
          started_at: string;
          slots: Record<string, unknown>;
        }[];
        careerPaths: { code?: string; name?: string }[];
      }
    | undefined;
  extrasLoading: boolean;
  extrasError: unknown;
  onRetryExtras: () => void;
}) {
  const roadmaps = extras?.roadmaps ?? [];
  const latest = roadmaps[0];
  const latestDetail = extras?.latestDetail ?? null;
  const transcriptCount = extras?.transcript.length ?? 0;
  const latestSession = extras?.sessions[0];
  const pathNames = new Map(
    (extras?.careerPaths ?? []).flatMap((cp) => (cp.code && cp.name ? [[cp.code, cp.name]] : [])),
  );

  const progress = latestDetail
    ? roadmapProgress(latestDetail.content.nodes, latestDetail.completed_node_ids)
    : { complete: new Set<string>(), total: 0 };
  const progressPct =
    progress.total > 0 ? Math.round((progress.complete.size / progress.total) * 100) : 0;

  const profilePct = transcriptCount > 0 ? 100 : 80;
  const latestPathLabel = latest?.career_path_code
    ? (pathNames.get(latest.career_path_code) ?? latest.career_path_code)
    : undefined;

  return (
    <div className="page-stack">
      {/* Top 2:1 Hero & Profile Completion */}
      <section className="dash-hero-grid">
        <div className="panel dash-hero">
          <div>
            <p className="dash-hero__eyebrow">
              {copy.semesterLabel(profile.semester)} · {copy.internshipLabel(profile.internship_target)}
            </p>
            <h1 className="dash-hero__title">{copy.welcome(profile.display_name || email)}</h1>
            <p className="dash-hero__body">
              {latestPathLabel
                ? `${copy.roadmap}: ${latestPathLabel} (${progressPct}% selesai).`
                : copy.consultationBody}
            </p>
          </div>
          <div className="dash-hero__actions">
            <Link
              href={latestSession ? `/chat/${encodeURIComponent(latestSession.id)}` : "/chat"}
              className="btn btn--primary"
            >
              <SparklesIcon size={16} />
              <span>{latestSession ? copy.continueSession : copy.start}</span>
            </Link>
            {latest?.id ? (
              <Link href={`/roadmaps/${encodeURIComponent(latest.id)}`} className="btn">
                {copy.openRoadmap}
              </Link>
            ) : (
              <Link href="/profile" className="btn">
                {id.profile.title}
              </Link>
            )}
          </div>
        </div>

        <aside className="panel profile-card">
          <div className="profile-card__head">
            <div>
              <h2>{copy.profile}</h2>
              <p className="profile-card__sub">
                {transcriptCount > 0 ? copy.aiReady : copy.noTranscript}
              </p>
            </div>
            <span className="pill pill--primary mono tabular-nums">{profilePct}%</span>
          </div>
          <div className="progress-track" aria-hidden="true">
            <div className="progress-fill" style={{ width: `${profilePct}%` }} />
          </div>
          <Link href="/profile" className="dash-link">
            <span>{id.profile.title}</span>
            <ArrowRightIcon size={15} />
          </Link>
        </aside>
      </section>

      {/* Real Data KPI Strip */}
      <section className="kpi-grid" aria-label={copy.progress}>
        <article className="panel kpi-card">
          <span className="kpi-card__label">{copy.transcriptCount}</span>
          <div className="kpi-card__row">
            <strong className="kpi-card__value tabular-nums">
              {copy.transcriptUnit(transcriptCount)}
            </strong>
            <span className="pill pill--teal tabular-nums">
              {copy.semesterLabel(profile.semester)}
            </span>
          </div>
          <p className="kpi-card__hint">
            {transcriptCount > 0 ? copy.complete : copy.noTranscript}
          </p>
        </article>

        <article className="panel kpi-card">
          <span className="kpi-card__label">{copy.progress}</span>
          <div className="kpi-card__row">
            <strong className="kpi-card__value tabular-nums">
              {progress.total > 0 ? `${progress.complete.size} / ${progress.total}` : "—"}
            </strong>
            <span className="pill pill--primary tabular-nums">{progressPct}%</span>
          </div>
          <p className="kpi-card__hint">
            {progress.total > 0 ? copy.nodes(progress.complete.size, progress.total) : copy.noProgress}
          </p>
        </article>

        <article className="panel kpi-card">
          <span className="kpi-card__label">{copy.studyTarget}</span>
          <div className="kpi-card__row">
            <strong className="kpi-card__value tabular-nums">
              {copy.hoursPerWeek(profile.hours_per_week)}
            </strong>
            <span className="pill pill--neutral">
              {profile.budget_pref === "paid_ok" ? id.profile.paid : id.profile.free}
            </span>
          </div>
          <p className="kpi-card__hint">{copy.internshipLabel(profile.internship_target)}</p>
        </article>
      </section>

      {/* Main 2-Column Workspace */}
      <AsyncState loading={extrasLoading} error={extrasError} onRetry={onRetryExtras}>
        <section className="dashboard-grid" id="roadmap">
          <article className="panel dash-card" id="konsultasi">
            <div style={{ display: "grid", gap: "0.75rem" }}>
              <div className="dash-card__head">
                <h2>{copy.consultation}</h2>
                <span className="pill pill--primary">
                  <SparklesIcon size={13} />
                  <span>{copy.aiBadge}</span>
                </span>
              </div>
              {latestSession ? (
                <div className="dash-card__excerpt">
                  <strong>
                    {copy.latestSession} · {id.chat.status[latestSession.status]}
                  </strong>
                  <p>
                    {formatDate.format(new Date(latestSession.started_at))} ·{" "}
                    {copy.internshipLabel(profile.internship_target)}
                  </p>
                </div>
              ) : (
                <div className="dash-card__excerpt">
                  <strong>{copy.noSession}</strong>
                  <p>{copy.consultationBody}</p>
                </div>
              )}
            </div>
            <div className="dash-card__footer">
              <span className="kpi-card__hint">{id.aiLabel}</span>
              <Link
                href={latestSession ? `/chat/${encodeURIComponent(latestSession.id)}` : "/chat"}
                className="btn btn--primary btn--sm"
              >
                {latestSession ? copy.continueSession : copy.start}
              </Link>
            </div>
          </article>

          <article className="panel dash-card">
            <div style={{ display: "grid", gap: "0.75rem" }}>
              <div className="dash-card__head">
                <div>
                  <h2>{copy.roadmap}</h2>
                  {latest?.career_path_code && (
                    <p className="kpi-card__hint">
                      {latestPathLabel} · <span className="mono">v{latest.version}</span>
                    </p>
                  )}
                </div>
                {progress.total > 0 && (
                  <span className="pill pill--teal mono tabular-nums">{progressPct}%</span>
                )}
              </div>
              {latestDetail ? (
                <>
                  {latestDetail.content.summary && (
                    <p className="kpi-card__hint">{latestDetail.content.summary}</p>
                  )}
                  <StagePreview detail={latestDetail} />
                </>
              ) : (
                <p className="kpi-card__hint">{copy.noRoadmap}</p>
              )}
            </div>
            <div className="dash-card__footer">
              {latest?.source === "ai" ? (
                <span className="kpi-card__hint">{id.aiLabel}</span>
              ) : (
                <span />
              )}
              <Link
                href={latest?.id ? `/roadmaps/${encodeURIComponent(latest.id)}` : "/roadmaps"}
                className="dash-link"
              >
                <span>{copy.openRoadmap}</span>
                <ArrowRightIcon size={15} />
              </Link>
            </div>
          </article>
        </section>

        <section className="panel">
          <div className="dash-card__head" style={{ marginBottom: "0.75rem" }}>
            <h2>{copy.activity}</h2>
            <Link href="/roadmaps" className="dash-link">
              <span>{id.roadmap.title}</span>
              <ArrowRightIcon size={15} />
            </Link>
          </div>
          {roadmaps.length > 0 ? (
            <ul className="activity-list">
              {roadmaps.map((roadmap) => (
                <li key={roadmap.id}>
                  <span className="activity-item__label">
                    <span className="activity-dot" aria-hidden="true" />
                    <Link
                      href={`/roadmaps/${encodeURIComponent(roadmap.id ?? "")}`}
                      style={{ fontWeight: 500, textDecoration: "none", color: "var(--text)" }}
                    >
                      {copy.created(
                        (roadmap.career_path_code
                          ? pathNames.get(roadmap.career_path_code) ?? roadmap.career_path_code
                          : undefined) ?? "—",
                      )}
                    </Link>
                  </span>
                  {roadmap.created_at && (
                    <time dateTime={roadmap.created_at}>
                      {formatDate.format(new Date(roadmap.created_at))}
                    </time>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="kpi-card__hint">{copy.noActivity}</p>
          )}
        </section>
      </AsyncState>
    </div>
  );
}

export function Dashboard() {
  const session = useAuth();
  const router = useRouter();
  const admin = session.status === "authenticated" && session.user.role === "admin";
  useEffect(() => {
    if (admin) router.replace("/admin");
  }, [admin, router]);
  if (session.status !== "authenticated" || admin) return null;
  return <StudentDashboard email={session.user.email} />;
}
