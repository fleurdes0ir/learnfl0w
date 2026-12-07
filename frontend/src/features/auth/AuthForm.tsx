"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertIcon, CompassIcon, EyeIcon, EyeOffIcon } from "@/components/Icons";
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
  const [showPassword, setShowPassword] = useState(false);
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
      <div className="auth-page">
        <main className="auth-card">
          <p role="status">{id.auth.checking}</p>
        </main>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <main className="auth-card">
        <div className="auth-brand">
          <span className="brand-mark" aria-hidden="true">
            <CompassIcon size={16} />
          </span>
          <div className="auth-brand__text">
            <span className="auth-brand__name">LearnFlow</span>
            <span className="auth-brand__sub">{id.appName}</span>
          </div>
        </div>

        <div className="auth-heading">
          <h1>{title}</h1>
          <p>{registering ? id.auth.registerSubtitle : id.auth.loginSubtitle}</p>
        </div>

        {error ? (
          <p role="alert" className="auth-alert">
            <AlertIcon size={16} style={{ flexShrink: 0, marginTop: "2px" }} />
            <span>{error}</span>
          </p>
        ) : (
          session.status === "anonymous" &&
          session.expired && (
            <p role="status" className="auth-status">
              {id.auth.expired}
            </p>
          )
        )}

        {session.status === "anonymous" && session.logoutFailed && (
          <p role="alert" className="auth-alert">
            <AlertIcon size={16} style={{ flexShrink: 0, marginTop: "2px" }} />
            <span>{id.auth.logoutFailed}</span>
          </p>
        )}

        <form onSubmit={submit}>
          <fieldset disabled={pending || session.status === "resolving"}>
            <div className="auth-field">
              <label htmlFor="email">{id.auth.email}</label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder={id.auth.emailPlaceholder}
                required
              />
            </div>

            <div className="auth-field">
              <label htmlFor="password">{id.auth.password}</label>
              <div className="auth-input-wrap">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={registering ? "new-password" : "current-password"}
                  placeholder={id.auth.passwordPlaceholder}
                  minLength={registering ? 10 : undefined}
                  maxLength={registering ? 128 : undefined}
                  required
                />
                <button
                  type="button"
                  className="icon-btn auth-input-toggle"
                  aria-label={showPassword ? id.auth.hidePassword : id.auth.showPassword}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? <EyeOffIcon size={17} /> : <EyeIcon size={17} />}
                </button>
              </div>
              {registering && <small>{id.auth.passwordHint}</small>}
            </div>

            <button className="btn btn--primary auth-submit" type="submit">
              {pending ? id.common.loading : title}
            </button>
          </fieldset>
        </form>

        <p className="auth-footer">
          {registering ? id.auth.hasAccount : id.auth.noAccount}{" "}
          <Link href={registering ? "/login" : "/register"}>
            {registering ? id.auth.login : id.auth.register}
          </Link>
        </p>
      </main>
    </div>
  );
}
