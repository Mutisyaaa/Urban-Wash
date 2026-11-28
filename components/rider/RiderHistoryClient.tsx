"use client";

import React, { useId, useMemo } from "react";
import Link from "next/link";
import { CheckCircle2, Truck, Wallet } from "lucide-react";
import {
  formatKsh,
  formatOrderTimestamp,
  ORDER_STATUS_META,
  type OrderStatus,
} from "@/lib/pricing";
import type { OrderWithItems } from "@/lib/types/orders";

export function RiderHistoryClient({ orders }: { orders: OrderWithItems[] }) {
  const captionId = useId();

  const completedRuns = useMemo(
    () =>
      orders.filter(
        (o) => o.status === "delivered" || o.status === "cancelled"
      ),
    [orders]
  );

  const summary = useMemo(() => {
    const delivered = completedRuns.filter((o) => o.status === "delivered");
    const totalValue = delivered.reduce(
      (sum, o) => sum + Number(o.total_amount),
      0
    );
    const mpesaCount = delivered.filter(
      (o) => o.payment_method === "mpesa"
    ).length;
    const codCount = delivered.filter(
      (o) => o.payment_method === "cash_on_delivery"
    ).length;
    return { deliveredCount: delivered.length, totalValue, mpesaCount, codCount };
  }, [completedRuns]);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-slate-500">
            <span>Completed Deliveries</span>
            <CheckCircle2
              className="h-4 w-4 text-emerald-600"
              aria-hidden="true"
            />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-[#0B1F3A]">
            {summary.deliveredCount}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-slate-500">
            <span>Value Delivered</span>
            <Wallet className="h-4 w-4 text-[#1B75FF]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-[#0B1F3A]">
            {formatKsh(summary.totalValue)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-slate-500">
            <span>Payment Breakdown</span>
            <Truck className="h-4 w-4 text-sky-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-sm font-bold tabular-nums text-[#0B1F3A]">
            {summary.mpesaCount} M-Pesa • {summary.codCount} COD
          </p>
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-extrabold text-[#0B1F3A]">
            Completed &amp; Closed Runs
          </h2>
          <Link
            href="/rider"
            className="text-xs font-bold text-[#1B75FF] hover:underline"
          >
            Back to Active Runs →
          </Link>
        </div>

        {completedRuns.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-xs font-semibold text-slate-500">
            No completed runs yet.
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby={captionId}
            className="table-wrapper"
          >
            <table
              className="uw-table"
              style={
                {
                  "--label-2": '"Customer"',
                  "--label-3": '"Location"',
                  "--label-4": '"Status"',
                  "--label-5": '"Completed"',
                  "--label-6": '"Amount"',
                } as React.CSSProperties
              }
            >
              <caption id={captionId} className="visually-hidden">
                Completed rider pickup and delivery history
              </caption>
              <thead>
                <tr>
                  <th scope="col">Order #</th>
                  <th scope="col">Customer</th>
                  <th scope="col">Location</th>
                  <th scope="col">Status</th>
                  <th scope="col">Completed</th>
                  <th scope="col">Amount</th>
                </tr>
              </thead>
              <tbody>
                {completedRuns.map((order) => {
                  const statusMeta =
                    ORDER_STATUS_META[order.status as OrderStatus] ??
                    ORDER_STATUS_META.delivered;
                  return (
                    <tr key={order.id}>
                      <th scope="row" className="tabular-nums">
                        {order.order_code}
                      </th>
                      <td>
                        <div className="font-semibold text-slate-800">
                          {order.customer_name}
                        </div>
                        <div className="text-xs tabular-nums text-slate-500">
                          {order.customer_phone}
                        </div>
                      </td>
                      <td className="max-w-52 truncate">
                        {order.pickup_address}
                      </td>
                      <td>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.label}
                          </span>
                          {order.customer_confirmed_at && (
                            <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              Customer Confirmed
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="text-xs tabular-nums text-slate-500">
                        {formatOrderTimestamp(
                          order.delivered_at ?? order.updated_at
                        )}
                      </td>
                      <td>
                        <div className="font-extrabold tabular-nums text-[#0B1F3A]">
                          {formatKsh(order.total_amount)}
                        </div>
                        <div className="text-[11px] uppercase text-slate-500">
                          {order.payment_status}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
