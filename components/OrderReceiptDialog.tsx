"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  MessageCircle,
  Printer,
  ReceiptText,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import {
  BUSINESS_EMAIL,
  BUSINESS_NAME,
  BUSINESS_PHONE_DISPLAY,
} from "@/lib/contact";
import {
  formatKsh,
  formatOrderDate,
  formatOrderTimestamp,
  ORDER_STATUS_META,
  type OrderStatus,
} from "@/lib/pricing";
import {
  buildPrintableReceiptHtml,
  buildReceiptWhatsAppUrl,
  formatPaymentMethodLabel,
  formatPaymentStatusLabel,
  formatReceiptPlainText,
  type ReceiptData,
} from "@/lib/receipt";

export function OrderReceiptDialog({
  receipt,
  onClose,
  whatsappRecipientPhone,
}: {
  receipt: ReceiptData | null;
  onClose: () => void;
  whatsappRecipientPhone?: string | null;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (receipt) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [receipt]);

  if (!receipt) {
    return <dialog ref={dialogRef} className="uw-dialog" />;
  }

  const statusMeta =
    ORDER_STATUS_META[(receipt.status as OrderStatus) ?? "order_placed"] ??
    ORDER_STATUS_META.order_placed;

  const isPaid = receipt.paymentStatus === "paid";

  const handlePrint = () => {
    const printWin = window.open("", "_blank", "noopener,noreferrer,width=780,height=900");
    if (!printWin) {
      window.print();
      return;
    }
    printWin.document.open();
    printWin.document.write(buildPrintableReceiptHtml(receipt));
    printWin.document.close();
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(formatReceiptPlainText(receipt));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const whatsappUrl = buildReceiptWhatsAppUrl(receipt, whatsappRecipientPhone);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      aria-labelledby="receipt-dialog-title"
      className="uw-dialog w-full max-w-2xl overflow-hidden bg-white text-slate-900"
    >
      {/* Official Branded Receipt Header */}
      <div className="bg-[#0B1F3A] px-6 py-5 text-white">
        <div className="flex items-start justify-between gap-4">
          <BrandLogo variant="light" compact />
          <div className="flex items-start gap-3">
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-sky-300">
                Official Digital Receipt
              </p>
              <h2
                id="receipt-dialog-title"
                className="text-lg font-extrabold tracking-wide text-white"
              >
                {receipt.orderCode}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close digital receipt"
              className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Receipt Body */}
      <div className="max-h-[75vh] overflow-y-auto p-6 space-y-5">
        {/* Status & Payment Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-slate-200 pb-4 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-slate-600">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
              <ReceiptText className="h-3.5 w-3.5 text-[#1B75FF]" aria-hidden="true" />
              Issued {formatOrderTimestamp(receipt.placedAt)}
            </span>
            <span>•</span>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusMeta.badgeClass}`}
            >
              {statusMeta.label}
            </span>
          </div>

          <span
            className={`rounded-full px-3 py-1 text-[11px] font-extrabold tracking-wider ${
              isPaid
                ? "bg-emerald-100 text-emerald-800"
                : "bg-amber-100 text-amber-800"
            }`}
          >
            {formatPaymentStatusLabel(receipt.paymentStatus)}
          </span>
        </div>

        {/* Customer & Pickup Metadata */}
        <div className="grid gap-4 rounded-2xl bg-[#F5F8FC] p-4 text-xs sm:grid-cols-2">
          <div className="space-y-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Customer
            </p>
            <p className="text-sm font-bold text-[#0B1F3A]">
              {receipt.customerName}
            </p>
            <p className="text-slate-600">{receipt.customerPhone}</p>
            <p className="text-slate-600">{receipt.pickupAddress}</p>
          </div>
          <div className="space-y-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Pickup &amp; Payment
            </p>
            <p className="text-sm font-bold text-[#0B1F3A]">
              {formatOrderDate(receipt.pickupDate)}
            </p>
            <p className="text-slate-600">{receipt.pickupTimeSlot}</p>
            <p className="text-slate-700">
              <span className="font-semibold">
                {formatPaymentMethodLabel(receipt.paymentMethod)}
              </span>
              {receipt.mpesaReference && (
                <span className="ml-1.5 font-mono text-[11px] text-emerald-700">
                  ({receipt.mpesaReference})
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Itemized Services Table */}
        <div className="overflow-hidden rounded-2xl border border-slate-200">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Service</th>
                <th className="px-3 py-2.5 text-right">Qty</th>
                <th className="px-3 py-2.5 text-right">Rate</th>
                <th className="px-4 py-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {receipt.items.map((item, idx) => (
                <tr key={`${item.serviceName}-${idx}`}>
                  <td className="px-4 py-3">
                    <p className="font-bold text-[#0B1F3A]">
                      {item.serviceName}
                    </p>
                    {item.variantLabel && (
                      <p className="text-xs text-slate-500">
                        {item.variantLabel}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-slate-700 whitespace-nowrap">
                    {item.quantity} {item.unitLabel}
                    {item.quantity === 1 ? "" : "s"}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-slate-600 whitespace-nowrap">
                    {formatKsh(item.unitPrice)}
                  </td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums text-[#0B1F3A] whitespace-nowrap">
                    {formatKsh(item.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals Breakdown */}
        <div className="ml-auto max-w-xs space-y-2 text-sm">
          <div className="flex items-center justify-between text-slate-600">
            <span>Subtotal</span>
            <span className="font-semibold tabular-nums">
              {formatKsh(receipt.subtotal)}
            </span>
          </div>

          {receipt.discountAmount > 0 && (
            <div className="flex items-center justify-between font-semibold text-emerald-700">
              <span>Bulk Discount</span>
              <span className="tabular-nums">
                -{formatKsh(receipt.discountAmount)}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between font-semibold text-emerald-700">
            <span>Pickup &amp; Delivery</span>
            <span>FREE (KSh 0)</span>
          </div>

          <div className="flex items-baseline justify-between border-t-2 border-[#0B1F3A] pt-2.5 text-base font-extrabold text-[#0B1F3A]">
            <span>{isPaid ? "Total Paid" : "Total Due"}</span>
            <span className="text-xl text-[#1B75FF] tabular-nums">
              {formatKsh(receipt.totalAmount)}
            </span>
          </div>
        </div>

        {receipt.specialInstructions && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900">
            <span className="font-bold">Special Instructions: </span>
            {receipt.specialInstructions}
          </div>
        )}

        {/* Business Footer */}
        <div className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-center text-[11px] text-slate-500">
          <p className="font-semibold text-slate-700">
            Call / WhatsApp: {BUSINESS_PHONE_DISPLAY} • {BUSINESS_EMAIL}
          </p>
          <p className="mt-0.5">
            Thank you for choosing {BUSINESS_NAME}! Clean. Fresh. Ready.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B75FF] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#145FD6]"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Print / Save PDF
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              WhatsApp
            </a>

            <button
              type="button"
              onClick={handleCopyText}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy Text
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
        </div>
      </div>
    </dialog>
  );
}
