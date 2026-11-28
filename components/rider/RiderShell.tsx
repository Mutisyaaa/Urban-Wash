"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  ClipboardCheck,
  ExternalLink,
  History,
  KeyRound,
  LogOut,
  Menu,
  ShieldCheck,
  Truck,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { UserAvatar } from "@/components/UserAvatar";
import { createClient } from "@/lib/supabase/client";
import type { RiderNavCounts } from "@/lib/rider/queries";
import type { ProfileRow } from "@/lib/types/database";

const PAGE_TITLES: Array<{ prefix: string; title: string; subtitle: string }> = [
  {
    prefix: "/rider/history",
    title: "Completed Runs & History",
    subtitle: "Past deliveries, cancellations, and collected KSh totals",
  },
  {
    prefix: "/rider/notifications",
    title: "Rider Dispatch Alerts",
    subtitle: "New run assignments and dispatch instructions",
  },
  {
    prefix: "/rider/settings",
    title: "Rider Account & Security",
    subtitle: "Profile photo, rider contact phone, and password settings",
  },
  {
    prefix: "/rider",
    title: "Active Dispatch Runs",
    subtitle: "Collect pickups, navigate stops, and complete doorstep deliveries",
  },
];

export function RiderShell({
  profile,
  counts,
  children,
}: {
  profile: ProfileRow;
  counts: RiderNavCounts;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const currentPage =
    PAGE_TITLES.find((item) =>
      item.prefix === "/rider"
        ? pathname === "/rider"
        : pathname.startsWith(item.prefix)
    ) ?? PAGE_TITLES[PAGE_TITLES.length - 1];

  const navLinks = [
    {
      href: "/rider",
      label: "Active Runs",
      shortLabel: "Runs",
      icon: Truck,
      exact: true,
      badge: counts.activeRuns,
    },
    {
      href: "/rider/history",
      label: "Run History",
      shortLabel: "History",
      icon: History,
      exact: false,
    },
    {
      href: "/rider/notifications",
      label: "Dispatch Alerts",
      shortLabel: "Alerts",
      icon: Bell,
      exact: false,
      badge: counts.unreadNotificationsCount,
    },
    {
      href: "/rider/settings",
      label: "Account & Photo",
      shortLabel: "Account",
      icon: KeyRound,
      exact: false,
    },
  ];

  const isLinkActive = (href: string, exact: boolean) =>
    exact
      ? pathname === href
      : pathname === href || pathname.startsWith(`${href}/`);

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  };

  const displayName =
    profile.full_name?.trim() || profile.email.split("@")[0] || "Rider";

  const sidebarBody = (
    <div className="flex h-full flex-col justify-between border-r border-slate-200 bg-gradient-to-b from-[#EFF6FF]/75 via-white to-white p-4 text-slate-700">
      <div className="space-y-6">
        <div className="flex items-start justify-between px-1">
          <div className="space-y-2">
            <Link
              href="/rider"
              onClick={() => setMobileOpen(false)}
              className="inline-block rounded-lg focus-visible:outline-2 focus-visible:outline-[#1B75FF]"
            >
              <BrandLogo variant="dark" compact showTagline={false} />
            </Link>
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-[#EFF6FF] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-[#1B75FF]">
                <Truck className="h-3 w-3 text-[#1B75FF]" aria-hidden="true" />
                RIDER DISPATCH
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close rider menu"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0B1F3A] lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Rider navigation" className="space-y-1">
          {navLinks.map((item) => {
            const Icon = item.icon;
            const active = isLinkActive(item.href, item.exact);
            return (
              <Link
                key={item.href}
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
            );
          })}
        </nav>
      </div>

      <div className="space-y-2 border-t border-slate-200 pt-4">
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-[#F5F8FC] px-3 py-2.5">
          <UserAvatar profile={profile} size="sm" shape="rounded" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-[#0B1F3A]">
              {displayName}
            </p>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#1B75FF]">
              {profile.role === "admin" ? "Admin Preview" : "Verified Rider"}
            </p>
          </div>
        </div>

        {profile.role === "admin" && (
          <Link
            href="/admin"
            onClick={() => setMobileOpen(false)}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-[#EFF6FF] px-3 py-2 text-xs font-bold text-[#1B75FF] hover:bg-blue-100"
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Admin Console
          </Link>
        )}

        <div className="grid grid-cols-2 gap-1.5 text-xs">
          <Link
            href="/track"
            className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Track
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
      <aside className="hidden lg:block lg:w-64 lg:shrink-0">
        <div className="sticky top-0 h-dvh">{sidebarBody}</div>
      </aside>

      {/* Mobile Header */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 text-[#0B1F3A] lg:hidden">
        <div className="flex items-center gap-2">
          <Link href="/rider">
            <BrandLogo variant="dark" compact showTagline={false} />
          </Link>
          <span className="rounded-full border border-blue-200 bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#1B75FF]">
            RIDER
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open rider menu"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-[#0B1F3A]"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
          Menu
        </button>
      </div>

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

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-lg font-extrabold tracking-tight text-[#0B1F3A] sm:text-xl">
                  {currentPage.title}
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                  Live Runs
                </span>
                {counts.codPendingCount > 0 && (
                  <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-amber-800">
                    {counts.codPendingCount} COD Pending
                  </span>
                )}
              </div>
              <p className="hidden text-xs text-slate-500 sm:block">
                {currentPage.subtitle}
              </p>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Light Mobile Bottom Bar */}
      <nav
        aria-label="Mobile rider navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md lg:hidden pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="grid grid-cols-4">
          {navLinks.map((tab) => {
            const Icon = tab.icon;
            const active = isLinkActive(tab.href, tab.exact);
            return (
              <li key={tab.href}>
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
