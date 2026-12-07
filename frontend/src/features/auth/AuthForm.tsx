"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, fallbackMessageForStatus } from "@/lib/api/client";
import { id } from "@/lib/i18n/id";
import { auth, useAuth } from "./auth-store";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const registering = mode === "register";
  const title = registering ? id.auth.register : id.auth.login;
  const router = useRouter();
  const session = useAuth();
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const destination =
    session.status === "authenticated" ? (session.user.role === "admin" ? "/admin" : "/") : null;
  useEffect(() => {
    if (destination) router.replace(destination);
  }, [router, destination]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const credentials = {
      email: String(fields.get("email") ?? "").trim(),
      password: String(fields.get("password") ?? ""),
    };
    submitting.current = true;
    setPending(true);
    setError("");
    try {
      if (await auth[mode](credentials)) form.reset();
    } catch (failure) {
      const status = failure instanceof ApiError ? failure.status : undefined;
      setError(
        status === 0
          ? id.errors.network
          : status === undefined
            ? id.errors.unknown
            : fallbackMessageForStatus(status),
      );
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  if (session.status === "authenticated") {
    return (
      <main className="auth-card">
        <p role="status">{id.auth.checking}</p>
      </main>
    );
  }
  return (
    <main className="auth-card state-card">
      <p>{id.appName}</p>
      <h1>{title}</h1>
      {error ? (
        <p role="alert" className="auth-error">
          {error}
        </p>
      ) : (
        session.status === "anonymous" && session.expired && <p role="status">{id.auth.expired}</p>
      )}
      {session.status === "anonymous" && session.logoutFailed && (
        <p role="alert" className="auth-error">
          {id.auth.logoutFailed}
        </p>
      )}
      <form onSubmit={submit}>
        <fieldset disabled={pending || session.status === "resolving"}>
          <label htmlFor="email">{id.auth.email}</label>
          <input id="email" name="email" type="email" autoComplete="email" required />
          <label htmlFor="password">{id.auth.password}</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete={registering ? "new-password" : "current-password"}
            minLength={registering ? 10 : undefined}
            maxLength={registering ? 128 : undefined}
            required
          />
          {registering && <small>{id.auth.passwordHint}</small>}
          <button className="btn btn--primary" type="submit">
            {pending ? id.common.loading : title}
          </button>
        </fieldset>
      </form>
      <Link href={registering ? "/login" : "/register"}>
        {registering ? id.auth.login : id.auth.register}
      </Link>
    </main>
  );
}
