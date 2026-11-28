"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  Loader2,
  Plus,
  Truck,
  Wallet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { broadcastOrderUpdate } from "@/lib/realtime/orderTracking";
import {
  ACTIVE_ORDER_STATUSES,
  NEXT_ORDER_STAGE,
} from "@/lib/admin/constants";
import {
  formatKsh,
  formatOrderDate,
  formatOrderTimestamp,
  ORDER_STAGES,
  ORDER_STATUS_META,
  type OrderStatus,
} from "@/lib/pricing";
import { AdminOrderInspectorDialog } from "@/components/admin/AdminOrderInspectorDialog";
import type {
  NotificationRow,
  ProfileRow,
  ServiceRow,
} from "@/lib/types/database";
import type { OrderWithItems } from "@/lib/types/orders";

const STAGE_BAR_COLORS: Record<Exclude<OrderStatus, "cancelled">, string> = {
  order_placed: "bg-sky-500",
  picked_up: "bg-indigo-500",
  in_cleaning: "bg-[#1B75FF]",
  out_for_delivery: "bg-amber-500",
  delivered: "bg-emerald-500",
};

export function AdminOverviewClient({
  initialOrders,
  initialServices,
  initialProfiles,
  initialNotifications,
}: {
  initialOrders: OrderWithItems[];
  initialServices: ServiceRow[];
  initialProfiles: ProfileRow[];
  initialNotifications: NotificationRow[];
}) {
  const router = useRouter();
  const [orders, setOrders] = useState<OrderWithItems[]>(initialOrders);
  const [profiles, setProfiles] = useState<ProfileRow[]>(initialProfiles);
  const [notifications, setNotifications] =
    useState<NotificationRow[]>(initialNotifications);
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const riders = useMemo(
    () => profiles.filter((p) => p.role === "rider" || p.role === "admin"),
    [profiles]
  );

  const profilesById = useMemo(
    () => Object.fromEntries(profiles.map((p) => [p.id, p])),
    [profiles]
  );

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) ?? null,
    [orders, selectedOrderId]
  );

  const showSuccess = (msg: string) => {
    setErrorMsg(null);
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const reloadAll = useCallback(async () => {
    const supabase = createClient();
    const [{ data: oData }, { data: pData }, { data: nData }] =
      await Promise.all([
        supabase
          .from("orders")
          .select("*, order_items(*)")
          .order("created_at", { ascending: false }),
        supabase
          .from("profiles")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase
          .from("notifications")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(20),
      ]);
    if (oData) setOrders(oData as unknown as OrderWithItems[]);
    if (pData) setProfiles(pData);
    if (nData) setNotifications(nData);
    router.refresh();
  }, [router]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("admin-overview-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        () => {
          reloadAll();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications" },
        () => {
          reloadAll();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [reloadAll]);

  const metrics = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== "cancelled");
    const paidOrders = validOrders.filter((o) => o.payment_status === "paid");
    const pendingPayOrders = validOrders.filter(
      (o) => o.payment_status === "pending"
    );
    const activeOrders = validOrders.filter((o) =>
      ACTIVE_ORDER_STATUSES.includes(o.status as OrderStatus)
    );
    const unassignedActive = activeOrders.filter((o) => !o.rider_id);
    const deliveredOrders = validOrders.filter((o) => o.status === "delivered");

    const grossPaid = paidOrders.reduce(
      (sum, o) => sum + Number(o.total_amount),
      0
    );
    const pendingCollection = pendingPayOrders.reduce(
      (sum, o) => sum + Number(o.total_amount),
      0
    );
    const totalRevenueAll = validOrders.reduce(
      (sum, o) => sum + Number(o.total_amount),
      0
    );
    const avgTicket =
      validOrders.length > 0 ? totalRevenueAll / validOrders.length : 0;
    const completionRate =
      validOrders.length > 0
        ? Math.round((deliveredOrders.length / validOrders.length) * 100)
        : 0;

    return {
      validCount: validOrders.length,
      paidCount: paidOrders.length,
      pendingPayCount: pendingPayOrders.length,
      grossPaid,
      pendingCollection,
      activeCount: activeOrders.length,
      unassignedCount: unassignedActive.length,
      deliveredCount: deliveredOrders.length,
      avgTicket,
      completionRate,
    };
  }, [orders]);

  const stageFunnel = useMemo(() => {
    const validCount = Math.max(
      1,
      orders.filter((o) => o.status !== "cancelled").length
    );
    return ORDER_STAGES.map((stage) => {
      const stageOrders = orders.filter((o) => o.status === stage.key);
      const amount = stageOrders.reduce(
        (sum, o) => sum + Number(o.total_amount),
        0
      );
      return {
        ...stage,
        count: stageOrders.length,
        amount,
        sharePct: Math.round((stageOrders.length / validCount) * 100),
      };
    });
  }, [orders]);

  const serviceBreakdown = useMemo(() => {
    const totals = new Map<string, { name: string; revenue: number; count: number }>();
    for (const svc of initialServices) {
      totals.set(svc.name, { name: svc.name, revenue: 0, count: 0 });
    }
    for (const order of orders) {
      if (order.status === "cancelled") continue;
      for (const item of order.order_items) {
        const prev = totals.get(item.service_name) ?? {
          name: item.service_name,
          revenue: 0,
          count: 0,
        };
        prev.revenue += Number(item.line_total);
        prev.count += 1;
        totals.set(item.service_name, prev);
      }
    }
    const list = Array.from(totals.values()).sort(
      (a, b) => b.revenue - a.revenue
    );
    const maxRevenue = Math.max(1, ...list.map((i) => i.revenue));
    return { list, maxRevenue };
  }, [orders, initialServices]);

  const sevenDayAndPayment = useMemo(() => {
    const days: Array<{ key: string; label: string; count: number; total: number }> = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(d.getDate()).padStart(2, "0")}`;
      const label = d.toLocaleDateString("en-US", { weekday: "short" });
      days.push({ key, label, count: 0, total: 0 });
    }
    const dayMap = new Map(days.map((d) => [d.key, d]));

    let mpesa = 0;
    let cod = 0;
    let card = 0;

    for (const order of orders) {
      const dt = new Date(order.placed_at);
      if (!Number.isNaN(dt.getTime())) {
        const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(
          2,
          "0"
        )}-${String(dt.getDate()).padStart(2, "0")}`;
        const bucket = dayMap.get(key);
        if (bucket && order.status !== "cancelled") {
          bucket.count += 1;
          bucket.total += Number(order.total_amount);
        }
      }
      if (order.status !== "cancelled") {
        if (order.payment_method === "mpesa") mpesa += 1;
        else if (order.payment_method === "cash_on_delivery") cod += 1;
        else card += 1;
      }
    }

    const maxCount = Math.max(1, ...days.map((d) => d.count));
    const payTotal = Math.max(1, mpesa + cod + card);
    return {
      days,
      maxCount,
      mpesaPct: Math.round((mpesa / payTotal) * 100),
      codPct: Math.round((cod / payTotal) * 100),
      cardPct: Math.round((card / payTotal) * 100),
      mpesa,
      cod,
      card,
    };
  }, [orders]);

  const triageQueue = useMemo(() => {
    return orders
      .filter((o) => {
        if (o.status === "cancelled") return false;
        const isActive = ACTIVE_ORDER_STATUSES.includes(o.status as OrderStatus);
        const isUnpaidDelivered =
          o.status === "delivered" && o.payment_status === "pending";
        return isActive || isUnpaidDelivered;
      })
      .sort((a, b) => {
        const score = (o: OrderWithItems) => {
          if (!o.rider_id && o.status !== "delivered") return 0;
          if (o.status === "delivered" && o.payment_status === "pending") return 1;
          return 2;
        };
        return score(a) - score(b);
      })
      .slice(0, 8);
  }, [orders]);

  const fleetStats = useMemo(() => {
    return riders.map((rider) => {
      const assigned = orders.filter((o) => o.rider_id === rider.id);
      const active = assigned.filter((o) =>
        ACTIVE_ORDER_STATUSES.includes(o.status as OrderStatus)
      ).length;
      const delivered = assigned.filter((o) => o.status === "delivered").length;
      return { rider, active, delivered };
    });
  }, [riders, orders]);

  const quickAssignRider = async (orderId: number, riderId: string) => {
    setBusyId(`rider-${orderId}`);
    setErrorMsg(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("orders")
        .update({ rider_id: riderId || null })
        .eq("id", orderId);
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      await reloadAll();
      showSuccess(riderId ? "Rider assigned." : "Rider unassigned.");
    } finally {
      setBusyId(null);
    }
  };

  const quickAdvanceStage = async (order: OrderWithItems) => {
    const next = NEXT_ORDER_STAGE[order.status as OrderStatus];
    if (!next) return;
    setBusyId(`adv-${order.id}`);
    setErrorMsg(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("orders")
        .update({ status: next.next })
        .eq("id", order.id);
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      void broadcastOrderUpdate(order.order_code, next.next);
      await reloadAll();
      showSuccess(
        `${order.order_code} moved to ${ORDER_STATUS_META[next.next].label}.`
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          {toast}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800"
        >
          {errorMsg}
        </div>
      )}

      {/* 5 Executive KPI Cards */}
      <section aria-label="Operational key metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Gross Revenue (Paid)
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <Wallet className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-extrabold tabular-nums text-[#0B1F3A]">
            {formatKsh(metrics.grossPaid)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {metrics.paidCount} paid orders
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Pending Collection
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <Clock className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-extrabold tabular-nums text-[#0B1F3A]">
            {formatKsh(metrics.pendingCollection)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {metrics.pendingPayCount} unpaid orders
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Active Pipeline
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-[#1B75FF]">
              <ClipboardList className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-extrabold tabular-nums text-[#0B1F3A]">
            {metrics.activeCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            In pickup, wash, or transit
          </p>
        </div>

        <Link
          href="/admin/orders?rider=unassigned"
          className={`rounded-2xl border p-5 shadow-2xs transition ${
            metrics.unassignedCount > 0
              ? "border-amber-300 bg-amber-50/70 hover:bg-amber-50"
              : "border-slate-200 bg-white hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Unassigned Pickups
            </span>
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                metrics.unassignedCount > 0
                  ? "bg-amber-200 text-amber-900"
                  : "bg-slate-100 text-slate-500"
              }`}
            >
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-extrabold tabular-nums text-[#0B1F3A]">
            {metrics.unassignedCount}
          </p>
          <p className="mt-1 text-xs font-semibold text-[#1B75FF]">
            {metrics.unassignedCount > 0
              ? "Needs rider dispatch →"
              : "All active orders covered"}
          </p>
        </Link>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Delivered &amp; Avg Ticket
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-[#0B1F3A]">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-extrabold tabular-nums text-[#0B1F3A]">
            {metrics.deliveredCount}{" "}
            <span className="text-sm font-bold text-emerald-700">
              ({metrics.completionRate}%)
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Avg {formatKsh(metrics.avgTicket)} / order
          </p>
        </div>
      </section>

      {/* Interactive 5-Stage Pipeline Funnel */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-[#0B1F3A]">
              Live Order Pipeline Funnel
            </h2>
            <p className="text-xs text-slate-500">
              Click any stage to filter the Dispatch Center.
            </p>
          </div>
          <Link
            href="/admin/orders"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#1B75FF] hover:underline"
          >
            Open Dispatch Board
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {/* Proportional Bar */}
        <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
          {stageFunnel.map((stage) =>
            stage.count > 0 ? (
              <div
                key={stage.key}
                style={{ width: `${Math.max(4, stage.sharePct)}%` }}
                className={`${STAGE_BAR_COLORS[stage.key]} transition-all`}
                title={`${stage.label}: ${stage.count}`}
              />
            ) : null
          )}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {stageFunnel.map((stage) => (
            <Link
              key={stage.key}
              href={`/admin/orders?status=${stage.key}`}
              className="group rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 transition hover:border-[#1B75FF] hover:bg-blue-50/40"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-600 group-hover:text-[#0B1F3A]">
                  {stage.label}
                </span>
                <span
                  className={`h-2.5 w-2.5 rounded-full ${STAGE_BAR_COLORS[stage.key]}`}
                />
              </div>
              <p className="mt-2 text-2xl font-extrabold tabular-nums text-[#0B1F3A]">
                {stage.count}
              </p>
              <p className="text-xs font-semibold tabular-nums text-slate-500">
                {formatKsh(stage.amount)}
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* Precision Analytics Row */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-6 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-[#0B1F3A]">
              Revenue by Service
            </h2>
            <Link
              href="/admin/services"
              className="text-xs font-bold text-[#1B75FF] hover:underline"
            >
              Manage Rates →
            </Link>
          </div>
          <div className="mt-4 space-y-3.5">
            {serviceBreakdown.list.map((svc) => {
              const pct = Math.round(
                (svc.revenue / serviceBreakdown.maxRevenue) * 100
              );
              return (
                <div key={svc.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700">{svc.name}</span>
                    <span className="font-extrabold tabular-nums text-[#0B1F3A]">
                      {formatKsh(svc.revenue)}{" "}
                      <span className="font-medium text-slate-400">
                        ({svc.count})
                      </span>
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-[#1B75FF]"
                      style={{ width: `${svc.revenue > 0 ? Math.max(4, pct) : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-6 sm:p-6">
          <h2 className="text-base font-extrabold text-[#0B1F3A]">
            7-Day Volume &amp; Payment Mix
          </h2>

          <div className="mt-4 flex h-36 items-end justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-4 pb-3 pt-5">
            {sevenDayAndPayment.days.map((day) => {
              const heightPct = Math.round(
                (day.count / sevenDayAndPayment.maxCount) * 100
              );
              return (
                <div
                  key={day.key}
                  className="flex flex-1 flex-col items-center gap-1.5 h-full justify-end"
                >
                  <span className="text-[11px] font-bold tabular-nums text-slate-600">
                    {day.count > 0 ? day.count : ""}
                  </span>
                  <div className="flex w-full max-w-8 flex-1 items-end">
                    <div
                      style={{
                        height: `${day.count > 0 ? Math.max(12, heightPct) : 4}%`,
                      }}
                      className={`w-full rounded-t-md transition-all ${
                        day.count > 0 ? "bg-[#1B75FF]" : "bg-slate-200"
                      }`}
                      title={`${day.label}: ${day.count} orders (${formatKsh(
                        day.total
                      )})`}
                    />
                  </div>
                  <span className="text-[10px] font-semibold text-slate-500">
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-5 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-600">
              <span>Payment Method Split</span>
              <span className="tabular-nums">
                M-Pesa {sevenDayAndPayment.mpesaPct}% • COD{" "}
                {sevenDayAndPayment.codPct}%
              </span>
            </div>
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                style={{ width: `${sevenDayAndPayment.mpesaPct}%` }}
                className="bg-emerald-500"
                title={`M-Pesa: ${sevenDayAndPayment.mpesa}`}
              />
              <div
                style={{ width: `${sevenDayAndPayment.codPct}%` }}
                className="bg-[#1B75FF]"
                title={`Cash on Delivery: ${sevenDayAndPayment.cod}`}
              />
              <div
                style={{ width: `${sevenDayAndPayment.cardPct}%` }}
                className="bg-slate-500"
                title={`Card: ${sevenDayAndPayment.card}`}
              />
            </div>
            <div className="flex flex-wrap gap-4 text-[11px] font-semibold text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                M-Pesa ({sevenDayAndPayment.mpesa})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#1B75FF]" />
                Cash on Delivery ({sevenDayAndPayment.cod})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-slate-500" />
                Card ({sevenDayAndPayment.card})
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Triage Queue + Fleet & Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-8 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-[#0B1F3A]">
                Action Required Queue (Triage Now)
              </h2>
              <p className="text-xs text-slate-500">
                Assign riders and advance stages right from the queue.
              </p>
            </div>
            <Link
              href="/admin/orders?new=1"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-[#0B1F3A] hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5 text-[#1B75FF]" aria-hidden="true" />
              New Order
            </Link>
          </div>

          {triageQueue.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
              <p className="text-sm font-semibold text-slate-600">
                All active orders are assigned, paid, and delivered!
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {triageQueue.map((order) => {
                const statusMeta =
                  ORDER_STATUS_META[order.status as OrderStatus] ??
                  ORDER_STATUS_META.order_placed;
                const next = NEXT_ORDER_STAGE[order.status as OrderStatus];
                const isUnassigned =
                  !order.rider_id && order.status !== "delivered";
                return (
                  <li
                    key={order.id}
                    className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold tabular-nums text-[#0B1F3A]">
                          {order.order_code}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                        {isUnassigned && (
                          <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-amber-900">
                            No Rider
                          </span>
                        )}
                        {order.payment_status === "pending" && (
                          <span className="rounded-md bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-rose-800">
                            Unpaid
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-slate-600">
                        <strong className="text-slate-800">
                          {order.customer_name}
                        </strong>{" "}
                        • {order.pickup_address} •{" "}
                        <span className="tabular-nums">
                          {formatOrderDate(order.pickup_date)} (
                          {formatKsh(order.total_amount)})
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label={`Assign rider for ${order.order_code}`}
                        disabled={busyId === `rider-${order.id}`}
                        value={order.rider_id ?? ""}
                        onChange={(e) =>
                          quickAssignRider(order.id, e.target.value)
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                      >
                        <option value="">Unassigned</option>
                        {riders.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.full_name || r.email}
                          </option>
                        ))}
                      </select>

                      {next && (
                        <button
                          type="button"
                          disabled={busyId === `adv-${order.id}`}
                          onClick={() => quickAdvanceStage(order)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#1B75FF] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#145FD6] disabled:opacity-60"
                        >
                          {busyId === `adv-${order.id}` && (
                            <Loader2
                              className="h-3 w-3 animate-spin"
                              aria-hidden="true"
                            />
                          )}
                          {next.actionLabel}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setSelectedOrderId(order.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-[#0B1F3A] hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Inspect
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Side Panel: Fleet Readiness + Recent Activity */}
        <aside className="space-y-6 lg:col-span-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0B1F3A]">
                <Truck className="h-4 w-4 text-[#1B75FF]" aria-hidden="true" />
                Fleet Readiness
              </h2>
              <Link
                href="/admin/users"
                className="text-xs font-bold text-[#1B75FF] hover:underline"
              >
                Roster →
              </Link>
            </div>
            <ul className="mt-3 space-y-2.5">
              {fleetStats.map(({ rider, active, delivered }) => (
                <li
                  key={rider.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-[#0B1F3A]">
                      {rider.full_name || rider.email}
                    </p>
                    <p className="text-[11px] uppercase tracking-wider text-slate-400">
                      {rider.role}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="font-extrabold text-[#1B75FF]">
                      {active} active
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {delivered} done
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0B1F3A]">
                <Bell className="h-4 w-4 text-[#1B75FF]" aria-hidden="true" />
                Recent Dispatch Events
              </h2>
              <Link
                href="/admin/notifications"
                className="text-xs font-bold text-[#1B75FF] hover:underline"
              >
                All →
              </Link>
            </div>

            {notifications.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                No notifications logged yet.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {notifications.slice(0, 6).map((n) => {
                  const recipient = profilesById[n.user_id];
                  return (
                    <li
                      key={n.id}
                      className="rounded-xl border border-slate-100 p-3 text-xs"
                    >
                      <p className="font-bold text-[#0B1F3A]">{n.title}</p>
                      <p className="mt-0.5 line-clamp-2 text-slate-600">
                        {n.message}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                        {recipient?.full_name || recipient?.email || "User"} •{" "}
                        {formatOrderTimestamp(n.created_at)}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </aside>
      </div>

      <AdminOrderInspectorDialog
        order={selectedOrder}
        riders={riders}
        onClose={() => setSelectedOrderId(null)}
        onUpdated={async (msg) => {
          await reloadAll();
          if (msg) showSuccess(msg);
        }}
      />
    </div>
  );
}
