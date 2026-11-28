"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  MessageCircle,
  Navigation,
  Package,
  Phone,
  Truck,
  Wallet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ACTIVE_ORDER_STATUSES } from "@/lib/admin/constants";
import { broadcastOrderUpdate } from "@/lib/realtime/orderTracking";
import {
  buildGoogleMapsUrl,
  formatKenyaWhatsAppUrl,
  RIDER_NEXT_STAGE,
} from "@/lib/rider/helpers";
import {
  formatKsh,
  formatOrderDate,
  ORDER_STATUS_META,
  type OrderStatus,
} from "@/lib/pricing";
import type { OrderWithItems } from "@/lib/types/orders";

type RunFilter = "all" | "order_placed" | "studio" | "out_for_delivery";

export function RiderDashboardClient({
  riderId,
  initialOrders,
}: {
  riderId: string;
  initialOrders: OrderWithItems[];
}) {
  const router = useRouter();
  const [orders, setOrders] = useState<OrderWithItems[]>(initialOrders);
  const [filter, setFilter] = useState<RunFilter>("all");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const showSuccess = (msg: string) => {
    setErrorMsg(null);
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const reloadRuns = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("orders")
      .select("*, order_items(*)")
      .eq("rider_id", riderId)
      .order("pickup_date", { ascending: true })
      .order("created_at", { ascending: false });

    if (data) {
      setOrders(data as unknown as OrderWithItems[]);
    }
    router.refresh();
  }, [riderId, router]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`rider-runs-${riderId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
          filter: `rider_id=eq.${riderId}`,
        },
        () => {
          reloadRuns();
        }
      )
      .subscribe();

    const onFocus = () => reloadRuns();
    window.addEventListener("focus", onFocus);

    return () => {
      window.removeEventListener("focus", onFocus);
      supabase.removeChannel(channel);
    };
  }, [reloadRuns, riderId]);

  const activeRuns = useMemo(
    () =>
      orders.filter((o) =>
        ACTIVE_ORDER_STATUSES.includes(o.status as OrderStatus)
      ),
    [orders]
  );

  const kpis = useMemo(() => {
    const waitingPickup = activeRuns.filter(
      (o) => o.status === "order_placed"
    ).length;
    const atStudio = activeRuns.filter(
      (o) => o.status === "picked_up" || o.status === "in_cleaning"
    ).length;
    const outForDelivery = activeRuns.filter(
      (o) => o.status === "out_for_delivery"
    ).length;
    const codToCollect = activeRuns
      .filter((o) => o.payment_status === "pending")
      .reduce((acc, o) => acc + Number(o.total_amount), 0);

    return { waitingPickup, atStudio, outForDelivery, codToCollect };
  }, [activeRuns]);

  const filteredRuns = useMemo(() => {
    if (filter === "all") return activeRuns;
    if (filter === "order_placed") {
      return activeRuns.filter((o) => o.status === "order_placed");
    }
    if (filter === "studio") {
      return activeRuns.filter(
        (o) => o.status === "picked_up" || o.status === "in_cleaning"
      );
    }
    return activeRuns.filter((o) => o.status === "out_for_delivery");
  }, [activeRuns, filter]);

  const handleAdvanceStatus = async (order: OrderWithItems) => {
    const step = RIDER_NEXT_STAGE[order.status as OrderStatus];
    if (!step) return;

    setBusyKey(`status-${order.id}`);
    setErrorMsg(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("orders")
        .update({ status: step.next })
        .eq("id", order.id);

      if (error) {
        setErrorMsg(error.message);
        return;
      }

      void broadcastOrderUpdate(order.order_code, step.next);
      await reloadRuns();
      showSuccess(
        `Order ${order.order_code} updated to ${
          ORDER_STATUS_META[step.next].label
        }.`
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleCollectPayment = async (order: OrderWithItems) => {
    setBusyKey(`pay-${order.id}`);
    setErrorMsg(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("orders")
        .update({ payment_status: "paid" })
        .eq("id", order.id);

      if (error) {
        setErrorMsg(error.message);
        return;
      }

      void broadcastOrderUpdate(order.order_code, order.status);
      await reloadRuns();
      showSuccess(`Recorded payment for ${order.order_code}.`);
    } finally {
      setBusyKey(null);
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

      {/* Shift KPIs */}
      <section aria-label="Rider shift metrics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Pickups Waiting
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#1B75FF]">
              <Clock className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-extrabold tabular-nums text-[#0B1F3A]">
            {kpis.waitingPickup}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Studio / Transit
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <Package className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-extrabold tabular-nums text-[#0B1F3A]">
            {kpis.atStudio}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Out for Delivery
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <Truck className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-extrabold tabular-nums text-[#0B1F3A]">
            {kpis.outForDelivery}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              COD to Collect
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <Wallet className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-extrabold tabular-nums text-[#0B1F3A]">
            {formatKsh(kpis.codToCollect)}
          </p>
        </div>
      </section>

      {/* Run Stage Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1">
          {[
            { id: "all", label: `All Active (${activeRuns.length})` },
            { id: "order_placed", label: `To Pick Up (${kpis.waitingPickup})` },
            { id: "studio", label: `At Studio (${kpis.atStudio})` },
            {
              id: "out_for_delivery",
              label: `Delivering (${kpis.outForDelivery})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={filter === tab.id}
              onClick={() => setFilter(tab.id as RunFilter)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                filter === tab.id
                  ? "bg-[#1B75FF] text-white shadow-2xs"
                  : "text-slate-600 hover:text-[#0B1F3A]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <Link
          href="/rider/history"
          className="text-xs font-bold text-[#1B75FF] hover:underline"
        >
          View Completed Runs →
        </Link>
      </div>

      {/* Run Cards */}
      {filteredRuns.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Truck className="mx-auto h-9 w-9 text-slate-400" aria-hidden="true" />
          <h2 className="mt-3 text-base font-extrabold text-[#0B1F3A]">
            No active runs in this queue
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            New pickups and deliveries assigned to you by Dispatch will appear
            here automatically in real time.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {filteredRuns.map((order) => {
            const currentStatus =
              (order.status as OrderStatus) ?? "order_placed";
            const statusMeta =
              ORDER_STATUS_META[currentStatus] ?? ORDER_STATUS_META.order_placed;
            const nextStep = RIDER_NEXT_STAGE[currentStatus];
            const waUrl = formatKenyaWhatsAppUrl(
              order.customer_phone,
              `Hi ${order.customer_name}, this is your Urban Wash rider for order ${order.order_code}.`
            );
            const mapsUrl = buildGoogleMapsUrl(order.pickup_address);

            return (
              <article
                key={order.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
              >
                <div className="space-y-4">
                  {/* Card Top */}
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-lg font-extrabold tabular-nums text-[#0B1F3A]">
                          {order.order_code}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-medium tabular-nums text-slate-500">
                        {formatOrderDate(order.pickup_date)} •{" "}
                        {order.pickup_time_slot}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-base font-extrabold tabular-nums text-[#0B1F3A]">
                        {formatKsh(order.total_amount)}
                      </p>
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          order.payment_status === "paid"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {order.payment_status === "paid"
                          ? "Paid"
                          : `Collect (${order.payment_method.replace(
                              /_/g,
                              " "
                            )})`}
                      </span>
                    </div>
                  </div>

                  {/* Location + Navigate */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-[#F5F8FC] p-3">
                    <p className="flex min-w-0 flex-1 items-start gap-2 text-xs font-semibold text-slate-700">
                      <MapPin
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#1B75FF]"
                        aria-hidden="true"
                      />
                      <span>{order.pickup_address}</span>
                    </p>
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1B75FF] hover:bg-blue-50"
                    >
                      <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                      Navigate
                    </a>
                  </div>

                  {/* Customer Contact */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#0B1F3A]">
                        {order.customer_name}
                      </p>
                      <p className="text-xs tabular-nums text-slate-500">
                        {order.customer_phone}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <a
                        href={`tel:${order.customer_phone}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-[#0B1F3A] hover:bg-slate-50"
                      >
                        <Phone className="h-3.5 w-3.5 text-[#1B75FF]" aria-hidden="true" />
                        Call
                      </a>
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                        >
                          <MessageCircle
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          WhatsApp
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Garments & Special Instructions */}
                  <div className="space-y-2 border-t border-slate-100 pt-3">
                    <ul className="space-y-1 text-xs text-slate-600">
                      {order.order_items.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between"
                        >
                          <span>
                            {item.service_name}
                            {item.variant_label
                              ? ` (${item.variant_label})`
                              : ""}
                          </span>
                          <strong className="tabular-nums text-[#0B1F3A]">
                            {item.quantity} {item.unit_label}
                          </strong>
                        </li>
                      ))}
                    </ul>

                    {order.special_instructions && (
                      <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                        Care note: {order.special_instructions}
                      </p>
                    )}
                  </div>
                </div>

                {/* Action Bar */}
                <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                  {order.payment_status === "pending" && (
                    <button
                      type="button"
                      disabled={busyKey === `pay-${order.id}`}
                      onClick={() => handleCollectPayment(order)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
                    >
                      {busyKey === `pay-${order.id}` ? (
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      Mark Collected
                    </button>
                  )}

                  {nextStep && (
                    <button
                      type="button"
                      disabled={busyKey === `status-${order.id}`}
                      onClick={() => handleAdvanceStatus(order)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1B75FF] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#145FD6] disabled:opacity-60"
                    >
                      {busyKey === `status-${order.id}` ? (
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {nextStep.label}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
