"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AsyncState } from "@/components/AsyncState";
import { useAuth } from "@/features/auth/auth-store";
import { apiClient } from "@/lib/api/client";
import type { Profile } from "@/lib/api/types";
import { useResource } from "@/lib/api/use-resource";
import { id } from "@/lib/i18n/id";
import { loadProfile, isProfileComplete } from "./profile-api";
import { Transcript } from "./Transcript";

const copy = id.profile;

function ProfileForm({ profile, onSaved }: { profile?: Profile | null; onSaved: () => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (field: string) => String(form.get(field) ?? "").trim();
    const tags = (field: string) =>
      text(field)
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
    const interests = tags("interests");
    const skills = tags("skills");
    const target = text("target");
    setError(undefined);
    if (!target) {
      setError(id.errors.validation);
      return;
    }
    if (
      interests.length > 20 ||
      skills.length > 30 ||
      [...interests, ...skills].some((tag) => tag.length > 60)
    ) {
      setError(copy.invalidTags);
      return;
    }

    setSaving(true);
    try {
      await apiClient.putProfile({
        display_name: text("name"),
        semester: Number(text("semester")),
        interests,
        current_skills: skills,
        hours_per_week: Number(text("hours")),
        internship_target: target,
        budget_pref: text("budget") === "paid_ok" ? "paid_ok" : "free",
        consent: form.has("consent"),
      });
      onSaved();
    } catch (failure) {
      setError(failure);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="panel">
      <h2>{copy.preferences}</h2>
      <fieldset className="form-grid" disabled={saving}>
        <label>
          {copy.displayName}
          <input
            name="name"
            autoComplete="name"
            maxLength={80}
            defaultValue={profile?.display_name ?? ""}
          />
        </label>
        <label>
          {copy.semester}
          <input
            name="semester"
            type="number"
            min={1}
            max={8}
            required
            defaultValue={profile?.semester}
          />
        </label>
        <label>
          {copy.interests}
          <input name="interests" defaultValue={profile?.interests?.join(", ")} />
          <small>{copy.commaHint}</small>
        </label>
        <label>
          {copy.skills}
          <input name="skills" defaultValue={profile?.current_skills?.join(", ")} />
          <small>{copy.commaHint}</small>
        </label>
        <label>
          {copy.hours}
          <input
            name="hours"
            type="number"
            min={1}
            max={80}
            required
            defaultValue={profile?.hours_per_week}
          />
        </label>
        <label>
          {copy.target}
          <input name="target" required defaultValue={profile?.internship_target} />
        </label>
        <label>
          {copy.budget}
          <select name="budget" defaultValue={profile?.budget_pref ?? "free"}>
            <option value="free">{copy.free}</option>
            <option value="paid_ok">{copy.paid}</option>
          </select>
        </label>
        <label className="checkbox-row">
          <input
            type="checkbox"
            name="consent"
            defaultChecked={isProfileComplete(profile)}
            required
          />
          {copy.consent}
        </label>
      </fieldset>
      <AsyncState loading={false} error={error}>
        {null}
      </AsyncState>
      <button className="btn btn--primary" disabled={saving}>
        {saving ? id.common.saving : id.common.save}
      </button>
    </form>
  );
}

function StudentProfile({ onboarding }: { onboarding: boolean }) {
  const resource = useResource(loadProfile);
  const [saved, setSaved] = useState(false);
  const complete = saved || isProfileComplete(resource.data);
  const transcriptStep = onboarding && complete;

  return (
    <div className="page-stack">
      <header>
        <h1>{onboarding ? copy.onboarding : copy.title}</h1>
        {onboarding && !transcriptStep && <p>{copy.onboardingIntro}</p>}
      </header>
      <AsyncState loading={resource.loading} error={resource.error} onRetry={resource.retry}>
        {!transcriptStep && <ProfileForm profile={resource.data} onSaved={() => setSaved(true)} />}
        {saved && (
          <p className="success-note" role="status">
            {copy.saved}
          </p>
        )}
        {complete && <Transcript />}
        {transcriptStep && (
          <Link className="btn btn--primary" href="/">
            {copy.dashboard}
          </Link>
        )}
      </AsyncState>
    </div>
  );
}

export function ProfilePage({ onboarding = false }: { onboarding?: boolean }) {
  const session = useAuth();
  if (session.status !== "authenticated") return null;
  if (session.user.role !== "student") return <p role="alert">{id.errors.forbidden}</p>;
  return <StudentProfile onboarding={onboarding} />;
}
