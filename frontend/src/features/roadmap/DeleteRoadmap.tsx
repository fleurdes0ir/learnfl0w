"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AsyncState } from "@/components/AsyncState";
import { apiClient } from "@/lib/api/client";
import { id } from "@/lib/i18n/id";

export function DeleteRoadmap({ roadmapId }: { roadmapId: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>();

  async function remove() {
    setPending(true);
    setError(undefined);
    try {
      await apiClient.deleteRoadmap(roadmapId);
      router.replace("/roadmaps");
    } catch (failure) {
      setError(failure);
      setPending(false);
    }
  }

  return (
    <section className="panel" aria-label={id.feedback.deleteRoadmap}>
      {confirm && <p>{id.feedback.confirmRoadmap}</p>}
      <AsyncState loading={false} error={error}>
        {null}
      </AsyncState>
      <button
        className="btn btn--danger"
        disabled={pending}
        onClick={() => {
          if (confirm) void remove();
          else setConfirm(true);
        }}
      >
        {pending ? id.common.saving : id.feedback.deleteRoadmap}
      </button>
      {confirm && (
        <button
          className="btn"
          disabled={pending}
          onClick={() => {
            setConfirm(false);
            setError(undefined);
          }}
        >
          {id.common.cancel}
        </button>
      )}
    </section>
  );
}
