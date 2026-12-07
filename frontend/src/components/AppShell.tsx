"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  AdminIcon,
  BookIcon,
  ChatIcon,
  CloseIcon,
  CompassIcon,
  DashboardIcon,
  LogoutIcon,
  MenuIcon,
  RoadmapIcon,
  SchoolIcon,
  SettingsIcon,
  SidebarToggleIcon,
  SparklesIcon,
} from "@/components/Icons";
import { auth, useAuth } from "@/features/auth/auth-store";
import { id } from "@/lib/i18n/id";

type NavItem = {
  href: string;
  label: string;
  icon: (props: { size?: number }) => ReactNode;
  secondary?: boolean;
};

function initialsFromEmail(email: string): string {
  const local = email.split("@")[0] ?? "LF";
  const parts = local.split(/[._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
  }
  return local.slice(0, 2).toUpperCase() || "LF";
}

function pageTitleForPath(pathname: string, links: NavItem[], fallback: string): string {
  const match = links.find(
    ({ href }) => pathname === href || (href !== "/" && pathname.startsWith(`${href}/`)),
  );
  return match?.label ?? fallback;
}

export function AppShell({ children }: { children: ReactNode }) {
  const session = useAuth();
  const pathname = usePathname();
  const [pending, setPending] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMobileOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  if (session.status !== "authenticated") return null;

  const { user } = session;
  const isAdmin = user.role === "admin";
  const links: NavItem[] = isAdmin
    ? [
        { href: "/admin", label: id.auth.admin, icon: AdminIcon },
        { href: "/catalog", label: id.catalog.title, icon: BookIcon },
        { href: "/account", label: id.auth.account, icon: SettingsIcon, secondary: true },
      ]
    : [
        { href: "/", label: id.auth.home, icon: DashboardIcon },
        { href: "/profile", label: id.profile.title, icon: SchoolIcon },
        { href: "/chat", label: id.dashboard.consultation, icon: ChatIcon },
        { href: "/roadmaps", label: id.roadmap.title, icon: RoadmapIcon },
        { href: "/catalog", label: id.catalog.title, icon: BookIcon },
        { href: "/account", label: id.auth.account, icon: SettingsIcon, secondary: true },
      ];

  const primaryLinks = links.filter((item) => !item.secondary);
  const secondaryLinks = links.filter((item) => item.secondary);
  const currentTitle = pageTitleForPath(
    pathname,
    links,
    isAdmin ? id.admin.dashboard : id.dashboard.title,
  );
  const initials = initialsFromEmail(user.email);

  async function logout() {
    setPending(true);
    await auth.logout();
    setPending(false);
  }

  function renderNavLink({ href, label, icon: Icon }: NavItem) {
    const active = pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
    return (
      <Link
        key={href}
        href={href}
        title={collapsed ? label : undefined}
        aria-current={active ? "page" : undefined}
        onClick={() => setMobileOpen(false)}
      >
        <Icon size={18} />
        <span className="app-sidebar__label">{label}</span>
      </Link>
    );
  }

  return (
    <>
      <a className="skip-link" href="#main-content">
        {id.auth.skipNavigation}
      </a>
      <div className={`app-shell${collapsed ? " app-shell--collapsed" : ""}`}>
        {mobileOpen && (
          <div
            className="app-backdrop"
            aria-hidden="true"
            onClick={() => setMobileOpen(false)}
          />
        )}
        <aside className={`app-sidebar${mobileOpen ? " app-sidebar--open" : ""}`}>
          <div className="app-sidebar__top">
            <div className="app-sidebar__header">
              <Link href={isAdmin ? "/admin" : "/"} className="app-brand">
                <span className="brand-mark" aria-hidden="true">
                  <CompassIcon size={16} />
                </span>
                <span className="app-sidebar__label">
                  LearnFlow<small>{id.appName}</small>
                </span>
              </Link>
              <button
                type="button"
                className="icon-btn desktop-only"
                aria-label={collapsed ? id.auth.expandSidebar : id.auth.collapseSidebar}
                aria-pressed={collapsed}
                onClick={() => setCollapsed((prev) => !prev)}
              >
                <SidebarToggleIcon size={18} />
              </button>
              <button
                type="button"
                className="icon-btn mobile-only"
                aria-label={id.auth.closeMenu}
                onClick={() => setMobileOpen(false)}
              >
                <CloseIcon size={18} />
              </button>
            </div>
            <nav className="app-nav" aria-label={id.auth.navigation}>
              {primaryLinks.map(renderNavLink)}
              {secondaryLinks.length > 0 && <div className="app-nav__divider" role="separator" />}
              {secondaryLinks.map(renderNavLink)}
            </nav>
          </div>

          <div className="app-sidebar__footer">
            <div className="user-chip">
              <span className="user-chip__avatar" aria-hidden="true">
                {initials}
              </span>
              <div className="user-chip__meta app-sidebar__label">
                <span className="user-chip__name" title={user.email}>
                  {user.email.split("@")[0]}
                </span>
                <span className="user-chip__role">
                  {isAdmin ? id.auth.roleAdmin : id.auth.roleStudent}
                </span>
              </div>
            </div>
            <button
              type="button"
              className="icon-btn"
              aria-label={id.auth.logout}
              title={id.auth.logout}
              disabled={pending}
              onClick={logout}
            >
              <LogoutIcon size={18} />
            </button>
          </div>
        </aside>

        <div className="app-workspace">
          <header className="app-topbar">
            <div className="app-topbar__left">
              <button
                type="button"
                className="icon-btn mobile-only"
                aria-label={id.auth.openMenu}
                aria-expanded={mobileOpen}
                onClick={() => setMobileOpen(true)}
              >
                <MenuIcon size={20} />
              </button>
              <span className="app-topbar__title">{currentTitle}</span>
            </div>
            <div className="app-topbar__right">
              {!isAdmin && (
                <Link href="/chat" className="btn btn--primary btn--sm">
                  <SparklesIcon size={15} />
                  <span>{id.dashboard.askAi}</span>
                </Link>
              )}
            </div>
          </header>
          <main className="app-content" id="main-content" tabIndex={-1}>
            {children}
          </main>
        </div>
      </div>
    </>
  );
}
