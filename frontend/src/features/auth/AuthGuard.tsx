"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import type { User } from "@/lib/api/types";
import { id } from "@/lib/i18n/id";
import { useAuth } from "./auth-store";

export function AuthGuard({ children, role }: { children: ReactNode; role?: User["role"] }) {
  const session = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (session.status === "anonymous") router.replace("/login");
  }, [router, session.status]);

  if (session.status !== "authenticated") {
    return (
      <main className="app-content">
        <p role="status">{id.auth.checking}</p>
      </main>
    );
  }
  if (role && session.user.role !== role) {
    return (
      <section>
        <h1>{id.auth.accessDenied}</h1>
        <p>{id.errors.forbidden}</p>
        <Link href="/">{id.auth.home}</Link>
      </section>
    );
  }
  return children;
}
