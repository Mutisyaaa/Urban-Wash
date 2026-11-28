"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { NavbarClient } from "@/components/NavbarClient";
import { Footer } from "@/components/Footer";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { RealtimeNotificationToasts } from "@/components/RealtimeNotificationToasts";
import type { ProfileRow } from "@/lib/types/database";

export function SiteChrome({
  initialProfile,
  initialUnreadCount,
  children,
}: {
  initialProfile: ProfileRow | null;
  initialUnreadCount: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isAdminRoute = pathname.startsWith("/admin");
  const isRiderRoute = pathname.startsWith("/rider");
  const isStaffUser =
    initialProfile?.role === "admin" || initialProfile?.role === "rider";
  const isWorkspaceShell =
    pathname.startsWith("/dashboard") || isAdminRoute || isRiderRoute;

  return (
    <>
      {!isWorkspaceShell && (
        <NavbarClient
          key={`${initialProfile?.id ?? "anon"}-${initialUnreadCount}`}
          initialProfile={initialProfile}
          initialUnreadCount={initialUnreadCount}
        />
      )}
      <div
        className={`flex-1 flex flex-col ${
          isAdminRoute || isRiderRoute || isStaffUser ? "" : "pb-16 md:pb-0"
        }`}
      >
        {children}
      </div>
      {!isWorkspaceShell && <Footer />}
      {!isAdminRoute && !isRiderRoute && !isStaffUser && <MobileBottomNav />}
      <RealtimeNotificationToasts initialProfile={initialProfile} />
    </>
  );
}
