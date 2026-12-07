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
    { href: "/account", label: id.auth.account },
  ];
  if (user.role === "admin") links.push({ href: "/admin", label: id.auth.admin });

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
      <header className="app-header">
        <Link href="/" className="app-brand">
          {id.appName}
        </Link>
        <nav aria-label={id.auth.navigation}>
          {links.map(({ href, label }) => (
            <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>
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
    </>
  );
}
