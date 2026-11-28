"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Package,
  Truck,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { NotificationRow, ProfileRow } from "@/lib/types/database";

interface ActiveUser {
  id: string;
  role: string;
}

interface ToastItem {
  notification: NotificationRow;
  paused: boolean;
}

const AUTO_DISMISS_MS = 12000;
const FALLBACK_POLL_MS = 10000;
const MAX_VISIBLE_TOASTS = 4;

function getNotificationVisual(title: string) {
  const lower = title.toLowerCase();
  if (lower.includes("cancel")) {
    return {
      icon: AlertTriangle,
      accent: "border-rose-200 bg-rose-50 text-rose-600",
      bar: "bg-rose-500",
    };
  }
  if (lower.includes("deliver") || lower.includes("confirm")) {
    return {
      icon: CheckCircle2,
      accent: "border-emerald-200 bg-emerald-50 text-emerald-600",
      bar: "bg-emerald-500",
    };
  }
  if (lower.includes("rider") || lower.includes("pickup")) {
    return {
      icon: Truck,
      accent: "border-amber-200 bg-amber-50 text-amber-600",
      bar: "bg-amber-500",
    };
  }
  if (lower.includes("order") || lower.includes("booking")) {
    return {
      icon: Package,
      accent: "border-blue-200 bg-blue-50 text-[#1B75FF]",
      bar: "bg-[#1B75FF]",
    };
  }
  return {
    icon: Bell,
    accent: "border-sky-200 bg-sky-50 text-[#1B75FF]",
    bar: "bg-[#1B75FF]",
  };
}

function getActionDestination(role: string, notification: NotificationRow) {
  if (role === "admin") {
    return notification.order_id ? "/admin/orders" : "/admin/notifications";
  }
  if (role === "rider") {
    return notification.order_id ? "/rider" : "/rider/notifications";
  }
  return notification.order_id ? "/dashboard" : "/dashboard/notifications";
}

function playSubtleChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
  } catch {
    // Ignore autoplay-blocked audio contexts
  }
}

export function RealtimeNotificationToasts({
  initialProfile,
}: {
  initialProfile: ProfileRow | null;
}) {
  const router = useRouter();
  const [authOverride, setAuthOverride] = useState<ActiveUser | null | undefined>(
    undefined
  );
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const seenIdsRef = useRef<Set<number>>(new Set());
  const latestSeenIdRef = useRef<number | null>(null);
  const timersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(
    new Map()
  );

  const activeUser: ActiveUser | null =
    authOverride !== undefined
      ? authOverride
      : initialProfile
      ? { id: initialProfile.id, role: initialProfile.role }
      : null;

  useEffect(() => {
    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!session?.user) {
        setAuthOverride(null);
        setToasts([]);
        seenIdsRef.current.clear();
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("id, role")
        .eq("id", session.user.id)
        .maybeSingle();

      setAuthOverride({
        id: session.user.id,
        role: profile?.role ?? "customer",
      });
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const dismissToast = useCallback((id: number) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.notification.id !== id));
  }, []);

  const scheduleDismiss = useCallback(
    (id: number) => {
      const existingTimer = timersRef.current.get(id);
      if (existingTimer) {
        clearTimeout(existingTimer);
      }
      const timer = setTimeout(() => {
        dismissToast(id);
      }, AUTO_DISMISS_MS);
      timersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  const handleMarkReadAndDismiss = useCallback(
    async (id: number) => {
      dismissToast(id);
      const supabase = createClient();
      await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("id", id);
      router.refresh();
    },
    [dismissToast, router]
  );

  const pushToast = useCallback(
    (row: NotificationRow) => {
      if (!row?.id || seenIdsRef.current.has(row.id)) return;
      seenIdsRef.current.add(row.id);
      if (latestSeenIdRef.current === null || row.id > latestSeenIdRef.current) {
        latestSeenIdRef.current = row.id;
      }

      playSubtleChime();

      setToasts((prev) => {
        const next = [{ notification: row, paused: false }, ...prev];
        return next.slice(0, MAX_VISIBLE_TOASTS);
      });
      scheduleDismiss(row.id);
      router.refresh();
    },
    [router, scheduleDismiss]
  );

  useEffect(() => {
    if (!activeUser?.id) return;

    let cancelled = false;
    const supabase = createClient();

    // Seed baseline latest notification ID so old notifications don't pop up on mount
    const seedBaseline = async () => {
      const { data } = await supabase
        .from("notifications")
        .select("id")
        .eq("user_id", activeUser.id)
        .order("id", { ascending: false })
        .limit(1);
      if (!cancelled) {
        latestSeenIdRef.current = data?.[0]?.id ?? 0;
      }
    };
    void seedBaseline();

    const checkForNewNotifications = async () => {
      if (cancelled || latestSeenIdRef.current === null) return;
      const { data } = await supabase
        .from("notifications")
        .select("*")
        .eq("user_id", activeUser.id)
        .eq("is_read", false)
        .gt("id", latestSeenIdRef.current)
        .order("id", { ascending: true })
        .limit(MAX_VISIBLE_TOASTS);

      if (!cancelled && data && data.length > 0) {
        for (const row of data) {
          pushToast(row);
        }
      }
    };

    const channel = supabase
      .channel(`popup-notifications-${activeUser.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${activeUser.id}`,
        },
        (payload) => {
          const row = payload.new as NotificationRow;
          pushToast(row);
        }
      )
      .subscribe();

    const pollInterval = setInterval(() => {
      void checkForNewNotifications();
    }, FALLBACK_POLL_MS);

    const onFocus = () => {
      void checkForNewNotifications();
    };
    window.addEventListener("focus", onFocus);

    const timersMap = timersRef.current;

    return () => {
      cancelled = true;
      clearInterval(pollInterval);
      window.removeEventListener("focus", onFocus);
      supabase.removeChannel(channel);
      timersMap.forEach((timer) => clearTimeout(timer));
      timersMap.clear();
    };
  }, [activeUser?.id, pushToast]);

  if (!activeUser || toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Live notifications"
      className="pointer-events-none fixed top-4 right-4 z-[70] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-3"
    >
      {toasts.map(({ notification }) => {
        const visual = getNotificationVisual(notification.title);
        const Icon = visual.icon;
        const href = getActionDestination(activeUser.role, notification);

        return (
          <div
            key={notification.id}
            role="status"
            onMouseEnter={() => {
              const t = timersRef.current.get(notification.id);
              if (t) {
                clearTimeout(t);
                timersRef.current.delete(notification.id);
              }
            }}
            onMouseLeave={() => scheduleDismiss(notification.id)}
            className="uw-toast-enter pointer-events-auto relative overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-xl shadow-slate-900/10 backdrop-blur-md"
          >
            <span
              aria-hidden="true"
              className={`absolute inset-y-0 left-0 w-1 ${visual.bar}`}
            />
            <div className="flex items-start gap-3 p-4 pl-5">
              <span
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${visual.accent}`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-extrabold text-[#0B1F3A]">
                    {notification.title}
                  </p>
                  <button
                    type="button"
                    onClick={() => dismissToast(notification.id)}
                    aria-label="Dismiss notification"
                    className="-mr-1 -mt-1 rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {notification.message}
                </p>

                <div className="mt-2.5 flex items-center gap-3">
                  <Link
                    href={href}
                    onClick={() => {
                      void handleMarkReadAndDismiss(notification.id);
                    }}
                    className="text-xs font-bold text-[#1B75FF] hover:underline"
                  >
                    Open →
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      void handleMarkReadAndDismiss(notification.id);
                    }}
                    className="text-[11px] font-semibold text-slate-400 hover:text-slate-700"
                  >
                    Mark as read
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
