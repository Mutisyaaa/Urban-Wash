"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  CheckCircle2,
  Loader2,
  Search,
  Send,
  Sparkles,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ACTIVE_ORDER_STATUSES } from "@/lib/admin/constants";
import { formatOrderTimestamp, type OrderStatus } from "@/lib/pricing";
import type { NotificationRow, ProfileRow } from "@/lib/types/database";
import type { OrderWithItems } from "@/lib/types/orders";

type AudienceMode = "single" | "all_riders" | "active_customers";

const OPS_TEMPLATES = [
  {
    label: "Rider 10 Mins Away",
    title: "Your Urban Wash Rider Is Nearby",
    message:
      "Our rider is about 10 minutes away for your scheduled pickup/delivery. Please keep your phone handy.",
  },
  {
    label: "In Cleaning",
    title: "Your Laundry Is Now In Cleaning",
    message:
      "Your garments have arrived at our facility and are being washed with gentle fabric-safe detergents.",
  },
  {
    label: "Out for Delivery",
    title: "Fresh & Folded — Out for Delivery",
    message:
      "Your clean laundry has left the studio and our rider is heading to your doorstep.",
  },
  {
    label: "M-Pesa Received",
    title: "Payment Confirmed via M-Pesa",
    message:
      "We have verified your M-Pesa payment. Thank you for choosing Urban Wash Kenya!",
  },
  {
    label: "Schedule Update",
    title: "Pickup Window Reminder",
    message:
      "Quick update regarding your pickup time window — reach us anytime on 0700 123 456 if you need to adjust.",
  },
];

export function AdminNotificationsClient({
  initialNotifications,
  profiles,
  orders,
  initialRecipientId = "",
}: {
  initialNotifications: NotificationRow[];
  profiles: ProfileRow[];
  orders: OrderWithItems[];
  initialRecipientId?: string;
}) {
  const router = useRouter();
  const [notifications, setNotifications] =
    useState<NotificationRow[]>(initialNotifications);
  const [audience, setAudience] = useState<AudienceMode>("single");
  const [recipientId, setRecipientId] = useState<string>(
    initialRecipientId || profiles[0]?.id || ""
  );
  const [relatedOrderId, setRelatedOrderId] = useState<string>("");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [readFilter, setReadFilter] = useState<"all" | "unread" | "read">("all");
  const [searchQuery, setSearchQuery] = useState("");

  const profilesById = useMemo(
    () => Object.fromEntries(profiles.map((p) => [p.id, p])),
    [profiles]
  );

  const ordersById = useMemo(
    () => Object.fromEntries(orders.map((o) => [o.id, o])),
    [orders]
  );

  const riderTargets = useMemo(
    () => profiles.filter((p) => p.role === "rider"),
    [profiles]
  );

  const activeCustomerIds = useMemo(() => {
    const ids = new Set<string>();
    for (const o of orders) {
      if (
        o.user_id &&
        ACTIVE_ORDER_STATUSES.includes(o.status as OrderStatus)
      ) {
        ids.add(o.user_id);
      }
    }
    return Array.from(ids);
  }, [orders]);

  const showSuccess = (msg: string) => {
    setErrorMsg(null);
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const reloadNotifications = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("notifications")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    if (data) setNotifications(data);
    router.refresh();
  }, [router]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("admin-notifications-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications" },
        () => {
          reloadNotifications();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [reloadNotifications]);

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    let targetIds: string[] = [];
    if (audience === "single") {
      if (recipientId) targetIds = [recipientId];
    } else if (audience === "all_riders") {
      targetIds = riderTargets.map((r) => r.id);
    } else {
      targetIds = activeCustomerIds;
    }

    if (targetIds.length === 0) {
      setErrorMsg(
        audience === "all_riders"
          ? "There are currently no accounts with the rider role."
          : audience === "active_customers"
          ? "There are no signed-in customers with active pipeline orders right now."
          : "Please choose a recipient."
      );
      return;
    }

    setSending(true);
    try {
      const supabase = createClient();
      const rows = targetIds.map((uid) => ({
        user_id: uid,
        order_id:
          audience === "single" && relatedOrderId
            ? Number(relatedOrderId)
            : null,
        title: title.trim(),
        message: message.trim(),
        channel: "in_app",
      }));

      const { error } = await supabase.from("notifications").insert(rows);
      if (error) {
        setErrorMsg(error.message);
        return;
      }

      setTitle("");
      setMessage("");
      setRelatedOrderId("");
      await reloadNotifications();
      showSuccess(`Dispatched notification to ${rows.length} recipient(s).`);
    } finally {
      setSending(false);
    }
  };

  const filteredLog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notifications.filter((n) => {
      if (readFilter === "unread" && n.is_read) return false;
      if (readFilter === "read" && !n.is_read) return false;
      if (!q) return true;
      const recipient = profilesById[n.user_id];
      const order = n.order_id ? ordersById[n.order_id] : undefined;
      return (
        n.title.toLowerCase().includes(q) ||
        n.message.toLowerCase().includes(q) ||
        (recipient?.full_name ?? "").toLowerCase().includes(q) ||
        (recipient?.email ?? "").toLowerCase().includes(q) ||
        (order?.order_code ?? "").toLowerCase().includes(q)
      );
    });
  }, [notifications, readFilter, searchQuery, profilesById, ordersById]);

  return (
    <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
      {/* Left Panel: Composer */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-5 sm:p-6">
        <div>
          <h2 className="text-base font-extrabold text-[#0B1F3A]">
            Compose Dispatch Alert
          </h2>
          <p className="text-xs text-slate-500">
            Send real-time in-app alerts to an individual, all riders, or active
            customers.
          </p>
        </div>

        {toast && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            {toast}
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800"
          >
            {errorMsg}
          </div>
        )}

        {/* Quick Kenyan Ops Templates */}
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <Sparkles className="h-3 w-3 text-[#1B75FF]" aria-hidden="true" />
            Quick Ops Templates
          </span>
          <div className="flex flex-wrap gap-1.5">
            {OPS_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => {
                  setTitle(tpl.title);
                  setMessage(tpl.message);
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-blue-200 hover:bg-blue-50 hover:text-[#1B75FF]"
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleDispatch} className="space-y-4">
          <div>
            <span className="mb-1.5 block text-xs font-bold text-slate-600">
              Target Audience
            </span>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1">
              {[
                { id: "single", label: "Single User" },
                { id: "all_riders", label: `Riders (${riderTargets.length})` },
                {
                  id: "active_customers",
                  label: `Active (${activeCustomerIds.length})`,
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={audience === opt.id}
                  onClick={() => setAudience(opt.id as AudienceMode)}
                  className={`rounded-lg px-2 py-2 text-[11px] font-bold transition ${
                    audience === opt.id
                      ? "bg-[#1B75FF] text-white shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {audience === "single" && (
            <>
              <div>
                <label
                  htmlFor="notif-recipient"
                  className="mb-1 block text-xs font-bold text-slate-600"
                >
                  Recipient
                </label>
                <select
                  id="notif-recipient"
                  required
                  value={recipientId}
                  onChange={(e) => setRecipientId(e.target.value)}
                  className="uw-input py-2 text-xs font-semibold"
                >
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name || p.email} ({p.role})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="notif-order"
                  className="mb-1 block text-xs font-bold text-slate-600"
                >
                  Related Order (Optional)
                </label>
                <select
                  id="notif-order"
                  value={relatedOrderId}
                  onChange={(e) => setRelatedOrderId(e.target.value)}
                  className="uw-input py-2 text-xs"
                >
                  <option value="">None</option>
                  {orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.order_code} — {o.customer_name}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div>
            <label
              htmlFor="notif-title"
              className="mb-1 block text-xs font-bold text-slate-600"
            >
              Title
            </label>
            <input
              id="notif-title"
              type="text"
              required
              placeholder="e.g. Rider Arriving Soon"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="uw-input py-2 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="notif-message"
              className="mb-1 block text-xs font-bold text-slate-600"
            >
              Message
            </label>
            <textarea
              id="notif-message"
              rows={3}
              required
              placeholder="Write clear dispatch or customer care instructions..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="uw-input py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={sending}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1B75FF] px-5 py-3 text-xs font-bold text-white shadow-xs hover:bg-[#145FD6] disabled:opacity-60"
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="h-4 w-4" aria-hidden="true" />
            )}
            Dispatch Notification
          </button>
        </form>
      </section>

      {/* Right Panel: Audit Log */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-7 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-[#0B1F3A]">
              Notifications Audit Log
            </h2>
            <p className="text-xs text-slate-500 tabular-nums">
              Showing {filteredLog.length} of {notifications.length} recent
              notifications
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            {(["all", "unread", "read"] as const).map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={readFilter === f}
                onClick={() => setReadFilter(f)}
                className={`rounded-lg px-3 py-1 text-xs font-bold capitalize transition ${
                  readFilter === f
                    ? "bg-[#1B75FF] text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search notifications log"
            placeholder="Filter by title, message, user, or order code..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="uw-input py-2 pl-9 text-xs"
          />
        </div>

        {filteredLog.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
            <Bell className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
            <p className="mt-2 text-xs font-semibold text-slate-500">
              No notifications match your current filter.
            </p>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {filteredLog.map((n) => {
              const recipient = profilesById[n.user_id];
              const linkedOrder = n.order_id ? ordersById[n.order_id] : undefined;
              return (
                <li
                  key={n.id}
                  className={`rounded-xl border p-4 text-xs ${
                    n.is_read
                      ? "border-slate-200 bg-white"
                      : "border-blue-200 bg-blue-50/40"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#0B1F3A]">
                          {n.title}
                        </span>
                        {linkedOrder && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-[#0B1F3A]">
                            {linkedOrder.order_code}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-600">{n.message}</p>
                    </div>

                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        n.is_read
                          ? "bg-slate-100 text-slate-500"
                          : "bg-[#1B75FF] text-white"
                      }`}
                    >
                      {n.is_read ? "Read" : "Unread"}
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                    <span>
                      To:{" "}
                      <strong className="text-slate-700">
                        {recipient?.full_name || recipient?.email || "User"}
                      </strong>{" "}
                      ({recipient?.role ?? "customer"})
                    </span>
                    <span className="tabular-nums">
                      {formatOrderTimestamp(n.created_at)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
