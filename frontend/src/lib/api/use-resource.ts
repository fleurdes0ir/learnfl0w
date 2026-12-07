"use client";

import { useCallback, useEffect, useState } from "react";

export function useResource<T>(load: () => Promise<T>) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ data?: T; error?: unknown }>({});
  const [loading, setLoading] = useState(true);
  const retry = useCallback(() => {
    setLoading(true);
    setAttempt((current) => current + 1);
  }, []);

  useEffect(() => {
    let active = true;
    load()
      .then(
        (data) => {
          if (active) setResult({ data });
        },
        (error: unknown) => {
          if (active) setResult({ error });
        },
      )
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt, load]);

  return { ...result, loading, retry };
}
