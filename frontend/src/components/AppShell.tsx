"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { auth, useAuth } from "@/features/auth/auth-store";
import { id } from "@/lib/i18n/id";

export function AppShell({ children }: { children: ReactNode }) {
  const session = useAuth();
  const pathname = usePathname();
  const [pending, setPending] = useState(false);
  if (session.status !== "authenticated") return null;

  const { user } = session;
  const links: { href: string; label: string }[] = [
    { href: "/", label: id.auth.home },
    { href: "/catalog", label: id.catalog.title },
    { href: "/account", label: id.auth.account },
  ];
  if (user.role === "admin") {
    links.splice(0, 1, { href: "/admin", label: id.auth.admin });
  } else {
    links.splice(
      1,
      0,
      { href: "/profile", label: id.profile.title },
      { href: "/chat", label: id.dashboard.consultation },
      { href: "/roadmaps", label: id.roadmap.title },
    );
  }

  async function logout() {
    setPending(true);
    await auth.logout();
    setPending(false);
  }

  return (
    <>
      <a className="skip-link" href="#main-content">
        {id.auth.skipNavigation}
      </a>
      <div className="app-shell">
        <header className="app-header">
          <Link href="/" className="app-brand">
            <span className="brand-mark" aria-hidden="true">
              LF
            </span>
            <span>
              LearnFlow<small>{id.appName}</small>
            </span>
          </Link>
          <nav aria-label={id.auth.navigation}>
            {links.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                aria-current={
                  pathname === href || (href !== "/" && pathname.startsWith(`${href}/`))
                    ? "page"
                    : undefined
                }
              >
                {label}
              </Link>
            ))}
          </nav>
          <button className="btn" disabled={pending} onClick={logout}>
            {pending ? id.common.loading : id.auth.logout}
          </button>
        </header>
        <main className="app-content" id="main-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </>
  );
}
