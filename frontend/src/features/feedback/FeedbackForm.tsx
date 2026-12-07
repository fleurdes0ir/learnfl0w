"use client";

import { useState, type FormEvent } from "react";
import { AsyncState } from "@/components/AsyncState";
import { apiClient } from "@/lib/api/client";
import type { FeedbackInput } from "@/lib/api/types";
import { id } from "@/lib/i18n/id";

const copy = id.feedback;

export function FeedbackForm({
  target,
  targetId,
}: {
  target: FeedbackInput["target_type"];
  targetId: string;
}) {
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<unknown>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || saved) return;
    const form = new FormData(event.currentTarget);
    const rating = Number(form.get("rating"));
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return;
    setError(undefined);
    setPending(true);
    try {
      await apiClient.createFeedback({
        target_type: target,
        target_id: targetId,
        rating,
        comment: String(form.get("comment") ?? "").trim() || undefined,
      });
      setSaved(true);
    } catch (failure) {
      setError(failure);
    } finally {
      setPending(false);
    }
  }

  return (
    <details className="panel">
      <summary>{copy.title}</summary>
      {saved ? (
        <p role="status">{copy.saved}</p>
      ) : (
        <form onSubmit={(event) => void submit(event)}>
          <fieldset className="form-grid" disabled={pending}>
            <label>
              {copy.rating}
              <select name="rating" defaultValue="" required>
                <option value="">{copy.choose}</option>
                {[1, 2, 3, 4, 5].map((rating) => (
                  <option key={rating}>{rating}</option>
                ))}
              </select>
            </label>
            <label>
              {copy.comment}
              <textarea name="comment" rows={3} maxLength={1000} />
            </label>
          </fieldset>
          <AsyncState loading={false} error={error}>
            {null}
          </AsyncState>
          <button className="btn btn--primary" disabled={pending}>
            {pending ? id.common.saving : copy.send}
          </button>
        </form>
      )}
    </details>
  );
}
