"use client";

import React, { useId, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Check,
  ExternalLink,
  Loader2,
  MapPin,
  Phone,
  ReceiptText,
  Truck,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { broadcastOrderUpdate } from "@/lib/realtime/orderTracking";
import { NEXT_ORDER_STAGE } from "@/lib/admin/constants";
import { OrderReceiptDialog } from "@/components/OrderReceiptDialog";
import { orderToReceiptData } from "@/lib/receipt";
import {
  formatKsh,
  formatOrderDate,
  formatOrderTimestamp,
  ORDER_STAGES,
  ORDER_STATUS_META,
  type OrderStatus,
} from "@/lib/pricing";
import { AdminModalDialog } from "@/components/admin/AdminModalDialog";
import type { ProfileRow } from "@/lib/types/database";
import type { OrderWithItems } from "@/lib/types/orders";

export function AdminOrderInspectorDialog({
  order,
  riders,
  onClose,
  onUpdated,
}: {
  order: OrderWithItems | null;
  riders: ProfileRow[];
  onClose: () => void;
  onUpdated: (message?: string) => Promise<void> | void;
}) {
  const titleId = useId();

  return (
    <AdminModalDialog
      open={Boolean(order)}
      onClose={onClose}
      labelledBy={titleId}
      wide
    >
      {order ? (
        <InspectorBody
          key={`${order.id}-${order.updated_at}`}
          titleId={titleId}
          order={order}
          riders={riders}
          onClose={onClose}
          onUpdated={onUpdated}
        />
      ) : (
        <div />
      )}
    </AdminModalDialog>
  );
}

function InspectorBody({
  titleId,
  order,
  riders,
  onClose,
  onUpdated,
}: {
  titleId: string;
  order: OrderWithItems;
  riders: ProfileRow[];
  onClose: () => void;
  onUpdated: (message?: string) => Promise<void> | void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);

  const [paymentStatus, setPaymentStatus] = useState(order.payment_status);
  const [mpesaRef, setMpesaRef] = useState(order.mpesa_reference ?? "");
  const [notifTitle, setNotifTitle] = useState(
    `Update on Order ${order.order_code}`
  );
  const [notifBody, setNotifBody] = useState("");

  const runMutation = async (
    key: string,
    fn: () => PromiseLike<{ error: { message: string } | null }>,
    successText: string
  ) => {
    setBusy(key);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const { error } = await fn();
      if (error) {
        setErrorMsg(error.message);
        return false;
      }
      setFeedback(successText);
      await onUpdated(successText);
      return true;
    } finally {
      setBusy(null);
    }
  };

  const currentStatus =
    (order.status as OrderStatus) in ORDER_STATUS_META
      ? (order.status as OrderStatus)
      : "order_placed";
  const statusMeta = ORDER_STATUS_META[currentStatus];
  const nextStage = NEXT_ORDER_STAGE[currentStatus];
  const activeStageIndex = ORDER_STAGES.findIndex(
    (s) => s.key === currentStatus
  );

  const handleStatusChange = async (nextStatus: OrderStatus) => {
    const supabase = createClient();
    const ok = await runMutation(
      "status",
      () => supabase.from("orders").update({ status: nextStatus }).eq("id", order.id),
      `Order ${order.order_code} updated to ${ORDER_STATUS_META[nextStatus].label}.`
    );
    if (ok) {
      void broadcastOrderUpdate(order.order_code, nextStatus);
    }
  };

  const handleRiderChange = async (riderId: string) => {
    const supabase = createClient();
    await runMutation(
      "rider",
      () =>
        supabase
          .from("orders")
          .update({ rider_id: riderId || null })
          .eq("id", order.id),
      riderId ? "Rider assigned to order." : "Rider unassigned from order."
    );
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    await runMutation(
      "payment",
      () =>
        supabase
          .from("orders")
          .update({
            payment_status: paymentStatus,
            mpesa_reference: mpesaRef.trim() || null,
          })
          .eq("id", order.id),
      `Payment reconciled (${paymentStatus}).`
    );
  };

  const handleSendQuickNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order.user_id || !notifTitle.trim() || !notifBody.trim()) return;
    const supabase = createClient();
    const ok = await runMutation(
      "notify",
      () =>
        supabase.from("notifications").insert({
          user_id: order.user_id!,
          order_id: order.id,
          title: notifTitle.trim(),
          message: notifBody.trim(),
          channel: "in_app",
        }),
      "Customer notification dispatched."
    );
    if (ok) setNotifBody("");
  };

  return (
    <div className="divide-y divide-slate-200">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 bg-gradient-to-r from-[#EFF6FF] via-[#F5F8FC] to-white px-6 py-5 text-[#0B1F3A]">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 id={titleId} className="text-xl font-extrabold tabular-nums">
                Order {order.order_code}
              </h2>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusMeta.badgeClass}`}
              >
                {statusMeta.label}
              </span>
              {order.customer_confirmed_at && (
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                  Customer Confirmed (
                  {formatOrderTimestamp(order.customer_confirmed_at)})
                </span>
              )}
              {order.is_demo && (
                <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#1B75FF]">
                  Demo Seed
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              Placed {formatOrderTimestamp(order.placed_at)} • Pickup{" "}
              {formatOrderDate(order.pickup_date)} ({order.pickup_time_slot})
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setReceiptOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0B1F3A] px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-slate-800"
            >
              <ReceiptText className="h-3.5 w-3.5 text-[#38BDF8]" aria-hidden="true" />
              Receipt
            </button>
            <Link
              href={`/track?code=${encodeURIComponent(order.order_code)}`}
              target="_blank"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1B75FF] hover:bg-blue-50"
            >
              Public Track
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close order inspector"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-[#0B1F3A]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="space-y-6 p-6">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800"
            >
              {errorMsg}
            </div>
          )}
          {feedback && (
            <div
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800"
            >
              {feedback}
            </div>
          )}

          {/* Pipeline Controls & Stage Timeline */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {nextStage && (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => handleStatusChange(nextStage.next)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B75FF] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#145FD6] disabled:opacity-60"
                  >
                    {busy === "status" ? (
                      <Loader2
                        className="h-3.5 w-3.5 animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {nextStage.actionLabel}
                  </button>
                )}

                <label htmlFor="inspector-status" className="visually-hidden">
                  Order status
                </label>
                <select
                  id="inspector-status"
                  disabled={busy !== null}
                  value={currentStatus}
                  onChange={(e) =>
                    handleStatusChange(e.target.value as OrderStatus)
                  }
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-[#0B1F3A]"
                >
                  {(Object.keys(ORDER_STATUS_META) as OrderStatus[]).map(
                    (st) => (
                      <option key={st} value={st}>
                        {ORDER_STATUS_META[st].label}
                      </option>
                    )
                  )}
                </select>
              </div>

              {currentStatus !== "cancelled" &&
                currentStatus !== "delivered" && (
                  <div className="flex items-center gap-2">
                    {!confirmCancel ? (
                      <button
                        type="button"
                        onClick={() => setConfirmCancel(true)}
                        className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50"
                      >
                        Cancel Order
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setConfirmCancel(false)}
                          className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700"
                        >
                          Keep
                        </button>
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={async () => {
                            await handleStatusChange("cancelled");
                            setConfirmCancel(false);
                          }}
                          className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                        >
                          Confirm Cancel
                        </button>
                      </>
                    )}
                  </div>
                )}
            </div>

            {currentStatus !== "cancelled" && (
              <ol className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-3 sm:grid-cols-5">
                {ORDER_STAGES.map((stage, idx) => {
                  const done =
                    activeStageIndex > idx || currentStatus === "delivered";
                  const current =
                    activeStageIndex === idx && currentStatus !== "delivered";
                  const ts = order[stage.timestampField];
                  return (
                    <li
                      key={stage.key}
                      className="flex items-start gap-2 text-xs"
                    >
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                          done
                            ? "bg-emerald-600 text-white"
                            : current
                            ? "bg-[#1B75FF] text-white ring-2 ring-blue-200"
                            : "bg-slate-200 text-slate-500"
                        }`}
                      >
                        {done ? (
                          <Check className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          idx + 1
                        )}
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`font-bold ${
                            done || current
                              ? "text-[#0B1F3A]"
                              : "text-slate-400"
                          }`}
                        >
                          {stage.shortLabel}
                        </p>
                        <p className="truncate text-[11px] tabular-nums text-slate-500">
                          {ts ? formatOrderTimestamp(ts) : "—"}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>

          {/* Customer / Rider Dispatch + Payment Reconciliation */}
          <div className="grid gap-5 md:grid-cols-2">
            <div className="space-y-3 rounded-2xl border border-slate-200 p-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Customer &amp; Dispatch
              </h3>
              <div className="space-y-1.5 text-sm">
                <p className="font-bold text-[#0B1F3A]">
                  {order.customer_name}
                </p>
                <a
                  href={`tel:${order.customer_phone}`}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums text-[#1B75FF] hover:underline"
                >
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                  {order.customer_phone}
                </a>
                <p className="flex items-start gap-1.5 text-xs text-slate-600">
                  <MapPin
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400"
                    aria-hidden="true"
                  />
                  <span>{order.pickup_address}</span>
                </p>
                {order.special_instructions && (
                  <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900">
                    Note: {order.special_instructions}
                  </p>
                )}
              </div>

              <div className="border-t border-slate-100 pt-3">
                <label
                  htmlFor="inspector-rider"
                  className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-600"
                >
                  <Truck className="h-3.5 w-3.5 text-[#1B75FF]" aria-hidden="true" />
                  Assigned Rider
                </label>
                <select
                  id="inspector-rider"
                  disabled={busy !== null}
                  value={order.rider_id ?? ""}
                  onChange={(e) => handleRiderChange(e.target.value)}
                  className="uw-input py-2 text-xs font-semibold"
                >
                  <option value="">Unassigned</option>
                  {riders.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.full_name || r.email} ({r.role})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <form
              onSubmit={handleSavePayment}
              className="space-y-3 rounded-2xl border border-slate-200 p-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Payment Reconciliation
                </h3>
                <span className="text-xs font-bold uppercase text-slate-600">
                  {order.payment_method.replace(/_/g, " ")}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="inspector-pay-status"
                    className="mb-1 block text-[11px] font-bold text-slate-500"
                  >
                    Payment Status
                  </label>
                  <select
                    id="inspector-pay-status"
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value)}
                    className="uw-input py-1.5 text-xs font-bold"
                  >
                    <option value="pending">pending</option>
                    <option value="paid">paid</option>
                    <option value="failed">failed</option>
                    <option value="refunded">refunded</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="inspector-mpesa-ref"
                    className="mb-1 block text-[11px] font-bold text-slate-500"
                  >
                    M-Pesa / Receipt Ref
                  </label>
                  <input
                    id="inspector-mpesa-ref"
                    type="text"
                    placeholder="e.g. UBW8K2M1"
                    value={mpesaRef}
                    onChange={(e) => setMpesaRef(e.target.value)}
                    className="uw-input py-1.5 text-xs font-semibold uppercase"
                  />
                </div>
              </div>

              {order.mpesa_phone && (
                <p className="text-xs tabular-nums text-slate-500">
                  M-Pesa Number: <strong>{order.mpesa_phone}</strong>
                </p>
              )}

              <button
                type="submit"
                disabled={busy !== null}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B75FF] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#145FD6] disabled:opacity-60"
              >
                {busy === "payment" && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                )}
                Save Payment
              </button>
            </form>
          </div>

          {/* Itemized Breakdown */}
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Items &amp; Billing
            </h3>
            <ul className="mt-2 divide-y divide-slate-100 rounded-2xl border border-slate-200 text-sm">
              {order.order_items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between px-4 py-2.5"
                >
                  <div>
                    <p className="font-semibold text-slate-800">
                      {item.service_name}
                    </p>
                    <p className="text-xs tabular-nums text-slate-500">
                      {item.variant_label ? `${item.variant_label} • ` : ""}
                      {item.quantity} {item.unit_label} ×{" "}
                      {formatKsh(item.unit_price)}
                    </p>
                  </div>
                  <span className="font-bold tabular-nums text-[#0B1F3A]">
                    {formatKsh(item.line_total)}
                  </span>
                </li>
              ))}
              {Number(order.discount_amount) > 0 && (
                <li className="flex items-center justify-between bg-emerald-50/60 px-4 py-2 text-xs font-bold tabular-nums text-emerald-700">
                  <span>Bulk Discount</span>
                  <span>-{formatKsh(order.discount_amount)}</span>
                </li>
              )}
              <li className="flex items-center justify-between bg-slate-50 px-4 py-3 font-extrabold tabular-nums text-[#0B1F3A]">
                <span>Total</span>
                <span className="text-[#1B75FF]">
                  {formatKsh(order.total_amount)}
                </span>
              </li>
            </ul>
          </div>

          {/* Direct Customer Notification */}
          {order.user_id ? (
            <form
              onSubmit={handleSendQuickNotification}
              className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
            >
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-[#1B75FF]" aria-hidden="true" />
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F3A]">
                  Notify Customer In-App
                </h3>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  aria-label="Notification title"
                  placeholder="Notification title"
                  value={notifTitle}
                  onChange={(e) => setNotifTitle(e.target.value)}
                  className="uw-input py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  aria-label="Notification message"
                  placeholder="e.g. Rider is 10 mins away at your gate"
                  value={notifBody}
                  onChange={(e) => setNotifBody(e.target.value)}
                  className="uw-input py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={busy !== null}
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-xs font-bold text-[#1B75FF] hover:bg-blue-50 disabled:opacity-60"
              >
                {busy === "notify" && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                )}
                Send Customer Alert
              </button>
            </form>
          ) : (
            <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-500">
              Walk-in / guest order without a linked customer account — contact via{" "}
              <strong className="tabular-nums">{order.customer_phone}</strong>.
            </p>
          )}
        </div>

        <OrderReceiptDialog
          receipt={receiptOpen ? orderToReceiptData(order) : null}
          onClose={() => setReceiptOpen(false)}
          whatsappRecipientPhone={order.customer_phone}
        />
      </div>
  );
}
