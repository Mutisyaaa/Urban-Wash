"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Bell,
  ClipboardList,
  Crown,
  ExternalLink,
  KeyRound,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { UserAvatar } from "@/components/UserAvatar";
import { createClient } from "@/lib/supabase/client";
import {
  hasAdminPermission,
  type AdminNavCounts,
  type AdminPermission,
} from "@/lib/admin/constants";
import type { ProfileRow } from "@/lib/types/database";

const PAGE_TITLES: Array<{ prefix: string; title: string; subtitle: string }> = [
  {
    prefix: "/admin/orders",
    title: "Dispatch & Orders",
    subtitle: "Kanban pipeline, rider assignments, and payment reconciliation",
  },
  {
    prefix: "/admin/services",
    title: "Services & Pricing",
    subtitle: "KSh service rates, 10kg+ bulk rules, and catalog visibility",
  },
  {
    prefix: "/admin/users",
    title: "Riders & Customers",
    subtitle: "Fleet workload, customer spend directory, and access roles",
  },
  {
    prefix: "/admin/notifications",
    title: "Broadcast & Alerts",
    subtitle: "Targeted dispatches, ops templates, and notification audit log",
  },
  {
    prefix: "/admin/settings",
    title: "Admin Account & Security",
    subtitle: "Operator contact details and password management",
  },
  {
    prefix: "/admin",
    title: "Operations Overview",
    subtitle: "Live revenue telemetry, pipeline health, and triage queue",
  },
];

export function AdminShell({
  profile,
  counts,
  children,
}: {
  profile: ProfileRow;
  counts: AdminNavCounts;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState("");

  const currentPage =
    PAGE_TITLES.find((item) =>
      item.prefix === "/admin"
        ? pathname === "/admin"
        : pathname.startsWith(item.prefix)
    ) ?? PAGE_TITLES[PAGE_TITLES.length - 1];

  const canViewOrders = hasAdminPermission(profile, "orders");

  const opsLinks = [
    {
      href: "/admin",
      label: "Overview",
      shortLabel: "Overview",
      icon: Activity,
      exact: true,
      permission: "overview" as AdminPermission,
    },
    {
      href: "/admin/orders",
      label: "Dispatch & Orders",
      shortLabel: "Dispatch",
      icon: ClipboardList,
      exact: false,
      permission: "orders" as AdminPermission,
      badge: counts.activeOrdersCount,
      alertCount: counts.unassignedCount,
    },
  ].filter((item) => hasAdminPermission(profile, item.permission));

  const managementLinks = [
    {
      href: "/admin/services",
      label: "Services & Pricing",
      shortLabel: "Services",
      icon: Settings2,
      exact: false,
      permission: "services" as AdminPermission,
    },
    {
      href: "/admin/users",
      label: "Riders & Customers",
      shortLabel: "Team",
      icon: Users,
      exact: false,
      permission: "users" as AdminPermission,
    },
    {
      href: "/admin/notifications",
      label: "Broadcast & Alerts",
      shortLabel: "Alerts",
      icon: Bell,
      exact: false,
      permission: "notifications" as AdminPermission,
      badge: counts.unreadNotificationsCount,
    },
  ].filter((item) => hasAdminPermission(profile, item.permission));

  const allMobileTabs = [...opsLinks, ...managementLinks];

  const isLinkActive = (href: string, exact: boolean) =>
    exact
      ? pathname === href
      : pathname === href || pathname.startsWith(`${href}/`);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickSearch.trim();
    if (!q) {
      router.push("/admin/orders");
      return;
    }
    router.push(`/admin/orders?q=${encodeURIComponent(q)}`);
  };

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  };

  const displayName =
    profile.full_name?.trim() || profile.email.split("@")[0] || "Admin";

  const sidebarBody = (
    <div className="flex h-full flex-col justify-between border-r border-slate-200 bg-gradient-to-b from-[#EFF6FF]/75 via-white to-white p-4 text-slate-700">
      <div className="space-y-6">
        {/* Brand + Ops Console Flag */}
        <div className="flex items-start justify-between px-1">
          <div className="space-y-2">
            <Link
              href="/admin"
              onClick={() => setMobileOpen(false)}
              className="inline-block rounded-lg focus-visible:outline-2 focus-visible:outline-[#1B75FF]"
            >
              <BrandLogo variant="dark" compact showTagline={false} />
            </Link>
            <div>
              {profile.is_main_admin ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-amber-800">
                  <Crown className="h-3 w-3 text-amber-600" aria-hidden="true" />
                  MAIN ADMIN
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-[#EFF6FF] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-[#1B75FF]">
                  <ShieldCheck className="h-3 w-3 text-[#1B75FF]" aria-hidden="true" />
                  OPS ADMIN
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close operations menu"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0B1F3A] lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation Groups */}
        <nav aria-label="Operations navigation" className="space-y-5">
          <div>
            <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">
              Operations
            </p>
            <ul className="space-y-1">
              {opsLinks.map((item) => {
                const Icon = item.icon;
                const active = isLinkActive(item.href, item.exact);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center justify-between rounded-r-xl border-l-4 px-3 py-2.5 text-sm font-semibold transition ${
                        active
                          ? "border-[#1B75FF] bg-[#EFF6FF] font-bold text-[#0B1F3A] shadow-2xs"
                          : "border-transparent text-slate-600 hover:bg-slate-50 hover:text-[#0B1F3A]"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon
                          className={`h-4 w-4 ${
                            active ? "text-[#1B75FF]" : "text-slate-400"
                          }`}
                          aria-hidden="true"
                        />
                        <span>{item.label}</span>
                      </span>
                      <span className="flex items-center gap-1">
                        {typeof item.alertCount === "number" &&
                          item.alertCount > 0 && (
                            <span
                              title={`${item.alertCount} unassigned`}
                              className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-amber-900"
                            >
                              {item.alertCount}!
                            </span>
                          )}
                        {typeof item.badge === "number" && item.badge > 0 && (
                          <span className="rounded-md bg-blue-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#1B75FF]">
                            {item.badge}
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>

          <div>
            <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">
              Management
            </p>
            <ul className="space-y-1">
              {managementLinks.map((item) => {
                const Icon = item.icon;
                const active = isLinkActive(item.href, item.exact);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center justify-between rounded-r-xl border-l-4 px-3 py-2.5 text-sm font-semibold transition ${
                        active
                          ? "border-[#1B75FF] bg-[#EFF6FF] font-bold text-[#0B1F3A] shadow-2xs"
                          : "border-transparent text-slate-600 hover:bg-slate-50 hover:text-[#0B1F3A]"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon
                          className={`h-4 w-4 ${
                            active ? "text-[#1B75FF]" : "text-slate-400"
                          }`}
                          aria-hidden="true"
                        />
                        <span>{item.label}</span>
                      </span>
                      {typeof item.badge === "number" && item.badge > 0 && (
                        <span className="rounded-md bg-blue-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#1B75FF]">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>
      </div>

      {/* Bottom Operator Footer (Admin-only, no customer dashboard links) */}
      <div className="space-y-2 border-t border-slate-200 pt-4">
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-[#F5F8FC] px-3 py-2.5">
          <UserAvatar profile={profile} size="sm" shape="rounded" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-[#0B1F3A]">
              {displayName}
            </p>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#1B75FF]">
              Ops Admin
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 text-xs">
          <Link
            href="/admin/settings"
            aria-current={pathname.startsWith("/admin/settings") ? "page" : undefined}
            onClick={() => setMobileOpen(false)}
            className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 font-semibold transition ${
              pathname.startsWith("/admin/settings")
                ? "border-blue-300 bg-[#EFF6FF] text-[#1B75FF]"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            Security
          </Link>
          <Link
            href="/"
            className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            Storefront
          </Link>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-rose-200/70 bg-rose-50/70 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh flex-col bg-[#F5F8FC] lg:flex-row">
      {/* Desktop Sticky Light Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0">
        <div className="sticky top-0 h-dvh">{sidebarBody}</div>
      </aside>

      {/* Mobile Header Bar */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 text-[#0B1F3A] lg:hidden">
        <div className="flex items-center gap-2">
          <Link href="/admin">
            <BrandLogo variant="dark" compact showTagline={false} />
          </Link>
          <span className="rounded-full border border-blue-200 bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#1B75FF]">
            OPS
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/admin/orders?new=1"
            className="inline-flex items-center gap-1 rounded-lg bg-[#1B75FF] px-2.5 py-1.5 text-xs font-bold text-white"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Order
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open operations menu"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-[#0B1F3A]"
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
            Menu
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="h-full w-72 max-w-[85dvw] shadow-2xl">
            {sidebarBody}
          </div>
          <div
            aria-hidden="true"
            onClick={() => setMobileOpen(false)}
            className="flex-1 bg-slate-900/40 backdrop-blur-xs"
          />
        </div>
      )}

      {/* Main Operations Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Command Header */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-lg font-extrabold tracking-tight text-[#0B1F3A] sm:text-xl">
                  {currentPage.title}
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                  Live Ops
                </span>
                {canViewOrders && counts.pendingPaymentsCount > 0 && (
                  <Link
                    href="/admin/orders"
                    className="hidden sm:inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-amber-800 hover:bg-amber-100"
                  >
                    {counts.pendingPaymentsCount} Pending Pay
                  </Link>
                )}
              </div>
              <p className="hidden text-xs text-slate-500 sm:block">
                {currentPage.subtitle}
              </p>
            </div>

            {canViewOrders && (
              <div className="flex flex-1 items-center justify-end gap-2.5 sm:flex-initial">
                <form
                  onSubmit={handleQuickSearch}
                  className="relative hidden md:block md:w-64 lg:w-72"
                >
                  <label htmlFor="admin-cmd-search" className="visually-hidden">
                    Jump to order code, customer, or phone
                  </label>
                  <Search
                    className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="admin-cmd-search"
                    type="search"
                    placeholder="Jump to UW code, name, phone..."
                    value={quickSearch}
                    onChange={(e) => setQuickSearch(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-[#F5F8FC] py-1.5 pl-9 pr-3 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-[#1B75FF] focus:bg-white focus:outline-none"
                  />
                </form>

                <Link
                  href="/admin/orders?new=1"
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-[#1B75FF] px-3.5 py-2 text-xs font-bold text-white shadow-sm shadow-blue-600/20 transition hover:bg-[#145FD6]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Walk-in Order
                </Link>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Light Mobile Ops Bottom Nav */}
      <nav
        aria-label="Mobile operations navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md lg:hidden pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="flex items-stretch">
          {allMobileTabs.map((tab) => {
            const Icon = tab.icon;
            const active = isLinkActive(tab.href, tab.exact);
            return (
              <li key={tab.href} className="flex-1">
                <Link
                  href={tab.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex flex-col items-center justify-center gap-1 border-t-2 py-2 text-[10px] font-bold transition ${
                    active
                      ? "border-[#1B75FF] bg-blue-50/50 text-[#1B75FF]"
                      : "border-transparent text-slate-500 hover:text-[#0B1F3A]"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{tab.shortLabel}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
