"use client";

import { useState } from "react";
import { id } from "@/lib/i18n/id";
import { auth, useAuth } from "./auth-store";

export function AccountSettings() {
  const session = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  if (session.status !== "authenticated") return null;

  async function deleteAccount() {
    setPending(true);
    setFailed(false);
    try {
      await auth.deleteAccount();
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <h1>{id.auth.account}</h1>
      <p>{session.user.email}</p>
      <section className="state-card" aria-labelledby="delete-account">
        <h2 id="delete-account">{id.auth.deleteAccount}</h2>
        {confirming ? (
          <>
            <p>{id.auth.deleteConfirm}</p>
            {failed && (
              <p role="alert" className="auth-error">
                {id.auth.deleteFailed}
              </p>
            )}
            <div className="account-actions">
              <button className="btn" disabled={pending} onClick={() => setConfirming(false)}>
                {id.common.cancel}
              </button>
              <button className="btn btn--danger" disabled={pending} onClick={deleteAccount}>
                {pending ? id.common.loading : id.auth.deleteAccount}
              </button>
            </div>
          </>
        ) : (
          <button
            className="btn"
            onClick={() => {
              setFailed(false);
              setConfirming(true);
            }}
          >
            {id.auth.deleteAccount}
          </button>
        )}
      </section>
    </>
  );
}
