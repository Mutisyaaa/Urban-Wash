"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  Loader2,
  PackageCheck,
  Plus,
  Wallet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { broadcastOrderUpdate } from "@/lib/realtime/orderTracking";
import { formatKsh } from "@/lib/pricing";
import { OrdersTable } from "@/components/OrdersTable";
import { OrderDetailDialog } from "@/components/OrderDetailDialog";
import type { OrderWithItems } from "@/lib/types/orders";

export function DashboardClientView({
  userId,
  initialOrders,
  showSummaryCards = true,
  showFilterTabs = false,
  title = "Dashboard",
}: {
  userId: string;
  initialOrders: OrderWithItems[];
  showSummaryCards?: boolean;
  showFilterTabs?: boolean;
  title?: string;
}) {
  const [orders, setOrders] = useState<OrderWithItems[]>(initialOrders);
  const [selectedOrder, setSelectedOrder] = useState<OrderWithItems | null>(
    null
  );
  const [filterTab, setFilterTab] = useState<
    "all" | "in_progress" | "delivered" | "cancelled"
  >("all");
  const [confirmingOrderId, setConfirmingOrderId] = useState<number | null>(
    null
  );
  const [confirmToast, setConfirmToast] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  const reloadOrders = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("orders")
      .select("*, order_items(*)")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (data) {
      const updated = data as unknown as OrderWithItems[];
      setOrders(updated);
      setSelectedOrder((prev) =>
        prev ? updated.find((o) => o.id === prev.id) ?? null : null
      );
    }
  }, [userId]);

  const awaitingConfirmationOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          (o.status === "out_for_delivery" || o.status === "delivered") &&
          !o.customer_confirmed_at
      ),
    [orders]
  );

  const handleConfirmDelivery = async (order: OrderWithItems) => {
    setConfirmingOrderId(order.id);
    setConfirmError(null);
    setConfirmToast(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc("confirm_order_delivery", {
        p_order_id: order.id,
      });
      if (error) {
        setConfirmError(error.message);
        return;
      }
      void broadcastOrderUpdate(order.order_code, "delivered");
      await reloadOrders();
      setConfirmToast(
        `Thank you! Delivery confirmed for order ${order.order_code}.`
      );
    } finally {
      setConfirmingOrderId(null);
    }
  };

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`user-orders-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
          filter: `user_id=eq.${userId}`,
        },
        () => {
          reloadOrders();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [reloadOrders, userId]);

  const stats = useMemo(() => {
    const totalOrders = orders.length;
    const inProgress = orders.filter((o) =>
      [
        "order_placed",
        "picked_up",
        "in_cleaning",
        "out_for_delivery",
      ].includes(o.status)
    ).length;
    const delivered = orders.filter((o) => o.status === "delivered").length;
    const totalSpent = orders
      .filter((o) => o.status !== "cancelled")
      .reduce((acc, o) => acc + Number(o.total_amount), 0);

    return { totalOrders, inProgress, delivered, totalSpent };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const base =
      filterTab === "all"
        ? orders
        : filterTab === "in_progress"
        ? orders.filter((o) =>
            [
              "order_placed",
              "picked_up",
              "in_cleaning",
              "out_for_delivery",
            ].includes(o.status)
          )
        : filterTab === "delivered"
        ? orders.filter((o) => o.status === "delivered")
        : orders.filter((o) => o.status === "cancelled");

    return showFilterTabs ? base : base.slice(0, 8);
  }, [orders, filterTab, showFilterTabs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0B1F3A] sm:text-3xl">
            {title}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Live order activity and pickup status updates.
          </p>
        </div>

        <Link
          href="/booking"
          className="inline-flex items-center gap-2 rounded-xl bg-[#1B75FF] px-5 py-2.5 text-sm font-bold text-white shadow-sm shadow-blue-600/20 transition hover:bg-[#145FD6]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Booking
        </Link>
      </div>

      {confirmToast && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{confirmToast}</span>
        </div>
      )}

      {confirmError && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800"
        >
          {confirmError}
        </div>
      )}

      {awaitingConfirmationOrders.length > 0 && (
        <section
          aria-label="Confirm delivery receipt"
          className="rounded-3xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-sky-50 p-5 shadow-xs sm:p-6"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-xs">
              <PackageCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-extrabold text-[#0B1F3A]">
                Expecting a Delivery? Confirm Receipt
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Once our rider drops off your fresh laundry, tap confirm below
                so our team knows everything arrived safely.
              </p>

              <div className="mt-4 space-y-2.5">
                {awaitingConfirmationOrders.map((order) => (
                  <div
                    key={order.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200/80 bg-white px-4 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold tabular-nums text-[#0B1F3A]">
                          {order.order_code}
                        </span>
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                          {order.status === "out_for_delivery"
                            ? "Out for Delivery"
                            : "Delivered by Rider"}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {order.pickup_address} • {formatKsh(order.total_amount)}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={confirmingOrderId === order.id}
                      onClick={() => handleConfirmDelivery(order)}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {confirmingOrderId === order.id ? (
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <CheckCircle2
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      )}
                      Confirm Delivery Received
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {showSummaryCards && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Total Orders
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[#1B75FF]">
                <ClipboardList className="h-5 w-5" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-3 text-3xl font-extrabold text-[#0B1F3A]">
              {stats.totalOrders}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                In Progress
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <Clock className="h-5 w-5" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-3 text-3xl font-extrabold text-[#0B1F3A]">
              {stats.inProgress}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Delivered
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-3 text-3xl font-extrabold text-[#0B1F3A]">
              {stats.delivered}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Total Spent
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-[#1B75FF]">
                <Wallet className="h-5 w-5" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-3 text-3xl font-extrabold text-[#0B1F3A]">
              {formatKsh(stats.totalSpent)}
            </p>
          </div>
        </div>
      )}

      {showFilterTabs && (
        <div
          role="tablist"
          aria-label="Filter orders by status"
          className="inline-flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-1.5"
        >
          {[
            { id: "all", label: "All" },
            { id: "in_progress", label: "In Progress" },
            { id: "delivered", label: "Delivered" },
            { id: "cancelled", label: "Cancelled" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filterTab === tab.id}
              onClick={() =>
                setFilterTab(
                  tab.id as "all" | "in_progress" | "delivered" | "cancelled"
                )
              }
              className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                filterTab === tab.id
                  ? "bg-[#1B75FF] text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-[#0B1F3A]">
            {showFilterTabs ? "Order History" : "Recent Orders"}
          </h2>
          {!showFilterTabs && (
            <Link
              href="/dashboard/orders"
              className="text-xs font-bold text-[#1B75FF] hover:underline"
            >
              View All
            </Link>
          )}
        </div>

        <OrdersTable
          orders={filteredOrders}
          caption="Customer laundry bookings"
          onSelectOrder={setSelectedOrder}
        />

        {orders.length === 0 && (
          <div className="mt-4 text-center">
            <Link
              href="/booking"
              className="inline-flex rounded-xl bg-[#1B75FF] px-5 py-2.5 text-xs font-bold text-white"
            >
              Book Your First Pickup
            </Link>
          </div>
        )}
      </section>

      <OrderDetailDialog
        order={selectedOrder}
        onClose={() => setSelectedOrder(null)}
        onOrderUpdated={reloadOrders}
      />
    </div>
  );
}
