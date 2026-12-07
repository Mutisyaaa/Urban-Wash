import {
  BUSINESS_EMAIL,
  BUSINESS_NAME,
  BUSINESS_PHONE_DISPLAY,
  BUSINESS_TAGLINE,
} from "./contact.ts";
import {
  formatKsh,
  formatOrderDate,
  formatOrderTimestamp,
  ORDER_STATUS_META,
  type OrderStatus,
} from "./pricing.ts";
import type { OrderWithItems } from "./types/orders.ts";

export interface ReceiptLineItem {
  serviceName: string;
  variantLabel?: string | null;
  quantity: number;
  unitLabel: string;
  unitPrice: number;
  lineTotal: number;
}

export interface ReceiptData {
  orderCode: string;
  status: string;
  placedAt: string;
  pickupDate: string;
  pickupTimeSlot: string;
  pickupAddress: string;
  customerName: string;
  customerPhone: string;
  specialInstructions?: string | null;
  paymentMethod: string;
  paymentStatus: string;
  mpesaReference?: string | null;
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  items: ReceiptLineItem[];
}

export function orderToReceiptData(order: OrderWithItems): ReceiptData {
  return {
    orderCode: order.order_code,
    status: order.status,
    placedAt: order.placed_at,
    pickupDate: order.pickup_date,
    pickupTimeSlot: order.pickup_time_slot,
    pickupAddress: order.pickup_address,
    customerName: order.customer_name,
    customerPhone: order.customer_phone,
    specialInstructions: order.special_instructions,
    paymentMethod: order.payment_method,
    paymentStatus: order.payment_status,
    mpesaReference: order.mpesa_reference,
    subtotal: Number(order.subtotal),
    discountAmount: Number(order.discount_amount),
    totalAmount: Number(order.total_amount),
    items: (order.order_items ?? []).map((item) => ({
      serviceName: item.service_name,
      variantLabel: item.variant_label,
      quantity: Number(item.quantity),
      unitLabel: item.unit_label,
      unitPrice: Number(item.unit_price),
      lineTotal: Number(item.line_total),
    })),
  };
}

export function formatPaymentMethodLabel(method: string): string {
  switch (method) {
    case "mpesa":
      return "M-Pesa";
    case "cash_on_delivery":
      return "Cash on Delivery";
    case "card":
      return "Card";
    default:
      return method;
  }
}

export function formatPaymentStatusLabel(status: string): string {
  switch (status) {
    case "paid":
      return "PAID";
    case "pending":
      return "PENDING";
    case "failed":
      return "FAILED";
    case "refunded":
      return "REFUNDED";
    default:
      return status.toUpperCase();
  }
}

export function formatReceiptPlainText(receipt: ReceiptData): string {
  const statusLabel =
    ORDER_STATUS_META[(receipt.status as OrderStatus) ?? "order_placed"]
      ?.label ?? receipt.status;

  const lines: string[] = [
    `*${BUSINESS_NAME.toUpperCase()} — DIGITAL RECEIPT*`,
    `${BUSINESS_TAGLINE}`,
    `--------------------------------`,
    `Receipt #: ${receipt.orderCode}`,
    `Date: ${formatOrderTimestamp(receipt.placedAt)}`,
    `Status: ${statusLabel}`,
    `Payment: ${formatPaymentMethodLabel(receipt.paymentMethod)} (${formatPaymentStatusLabel(receipt.paymentStatus)})`,
  ];

  if (receipt.mpesaReference) {
    lines.push(`M-Pesa Ref: ${receipt.mpesaReference}`);
  }

  lines.push(
    `--------------------------------`,
    `Customer: ${receipt.customerName}`,
    `Phone: ${receipt.customerPhone}`,
    `Address: ${receipt.pickupAddress}`,
    `Pickup: ${formatOrderDate(receipt.pickupDate)} (${receipt.pickupTimeSlot})`,
    `--------------------------------`,
    `*ITEMS*`
  );

  for (const item of receipt.items) {
    const unitSuffix = item.quantity === 1 ? "" : "s";
    const variant = item.variantLabel ? ` (${item.variantLabel})` : "";
    lines.push(
      `• ${item.serviceName}${variant}: ${item.quantity} ${item.unitLabel}${unitSuffix} × ${formatKsh(item.unitPrice)} = ${formatKsh(item.lineTotal)}`
    );
  }

  lines.push(`--------------------------------`);
  lines.push(`Subtotal: ${formatKsh(receipt.subtotal)}`);
  if (receipt.discountAmount > 0) {
    lines.push(`Discount: -${formatKsh(receipt.discountAmount)}`);
  }
  lines.push(`Pickup & Delivery: FREE (KSh 0)`);
  lines.push(`*TOTAL: ${formatKsh(receipt.totalAmount)}*`);
  lines.push(
    `--------------------------------`,
    `Call / WhatsApp: ${BUSINESS_PHONE_DISPLAY}`,
    `Email: ${BUSINESS_EMAIL}`,
    `Thank you for choosing ${BUSINESS_NAME}!`
  );

  return lines.join("\n");
}

function normalizeKenyaDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("254")) return digits;
  if (digits.startsWith("0") && digits.length >= 9) {
    return `254${digits.slice(1)}`;
  }
  return digits;
}

export function buildReceiptWhatsAppUrl(
  receipt: ReceiptData,
  recipientPhone?: string | null
): string {
  const text = encodeURIComponent(formatReceiptPlainText(receipt));
  if (recipientPhone && recipientPhone.trim()) {
    const normalized = normalizeKenyaDigits(recipientPhone);
    if (normalized.length >= 10) {
      return `https://wa.me/${normalized}?text=${text}`;
    }
  }
  return `https://wa.me/?text=${text}`;
}

function escapeHtml(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function buildPrintableReceiptHtml(receipt: ReceiptData): string {
  const statusLabel =
    ORDER_STATUS_META[(receipt.status as OrderStatus) ?? "order_placed"]
      ?.label ?? receipt.status;
  const paymentBadgeBg =
    receipt.paymentStatus === "paid" ? "#DCFCE7" : "#FEF3C7";
  const paymentBadgeColor =
    receipt.paymentStatus === "paid" ? "#166534" : "#92400E";

  const rowsHtml = receipt.items
    .map((item) => {
      const unitSuffix = item.quantity === 1 ? "" : "s";
      const variant = item.variantLabel
        ? `<div class="muted">${escapeHtml(item.variantLabel)}</div>`
        : "";
      return `<tr>
        <td>
          <strong>${escapeHtml(item.serviceName)}</strong>
          ${variant}
        </td>
        <td class="num">${escapeHtml(String(item.quantity))} ${escapeHtml(item.unitLabel)}${unitSuffix}</td>
        <td class="num">${escapeHtml(formatKsh(item.unitPrice))}</td>
        <td class="num"><strong>${escapeHtml(formatKsh(item.lineTotal))}</strong></td>
      </tr>`;
    })
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Urban Wash Receipt ${escapeHtml(receipt.orderCode)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #F5F8FC;
      color: #0F172A;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      max-width: 680px;
      margin: 0 auto;
      background: #FFFFFF;
      border-radius: 18px;
      overflow: hidden;
      border: 1px solid #E2E8F0;
      box-shadow: 0 12px 32px rgba(11, 31, 58, 0.08);
    }
    .header {
      background: #0B1F3A;
      color: #FFFFFF;
      padding: 24px 28px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
    }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand-title { font-size: 20px; font-weight: 900; letter-spacing: -0.02em; }
    .brand-title span { color: #38BDF8; }
    .tagline { font-size: 10px; font-weight: 700; letter-spacing: 0.14em; color: #BAE6FD; margin-top: 2px; }
    .receipt-meta { text-align: right; font-size: 12px; color: #CBD5E1; }
    .receipt-meta strong { display: block; font-size: 18px; color: #FFFFFF; }
    .body { padding: 24px 28px; }
    .status-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      padding-bottom: 18px;
      border-bottom: 1px dashed #CBD5E1;
      font-size: 12px;
    }
    .badge {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.04em;
      background: ${paymentBadgeBg};
      color: ${paymentBadgeColor};
    }
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
      margin: 18px 0 22px;
      padding: 14px 16px;
      background: #F8FAFC;
      border-radius: 12px;
      font-size: 12px;
      line-height: 1.5;
    }
    .label {
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #64748B;
      margin-bottom: 4px;
    }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th {
      text-align: left;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #64748B;
      border-bottom: 1px solid #E2E8F0;
      padding: 8px 6px;
    }
    td { padding: 11px 6px; border-bottom: 1px solid #F1F5F9; vertical-align: top; }
    .num { text-align: right; white-space: nowrap; }
    .muted { font-size: 11px; color: #64748B; margin-top: 2px; }
    .totals {
      margin-top: 16px;
      margin-left: auto;
      max-width: 280px;
      font-size: 13px;
    }
    .totals-row {
      display: flex;
      justify-content: space-between;
      padding: 5px 0;
      color: #475569;
    }
    .totals-row.discount { color: #047857; font-weight: 600; }
    .totals-row.free { color: #047857; font-weight: 600; }
    .totals-row.grand {
      margin-top: 8px;
      padding-top: 10px;
      border-top: 2px solid #0B1F3A;
      font-size: 17px;
      font-weight: 900;
      color: #0B1F3A;
    }
    .totals-row.grand span:last-child { color: #1B75FF; }
    .notes {
      margin-top: 18px;
      padding: 12px 14px;
      border-radius: 10px;
      background: #FFFBEB;
      border: 1px solid #FDE68A;
      font-size: 12px;
      color: #78350F;
    }
    .footer {
      background: #F8FAFC;
      border-top: 1px solid #E2E8F0;
      padding: 16px 28px;
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      font-size: 11px;
      color: #475569;
    }
    @media print {
      body { background: #FFFFFF; padding: 0; }
      .sheet { border: none; box-shadow: none; max-width: 100%; border-radius: 0; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div class="brand">
        <svg width="42" height="42" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle cx="5.5" cy="24" r="1.8" fill="#38BDF8" />
          <circle cx="8" cy="19" r="1.2" fill="#38BDF8" />
          <rect x="11" y="6" width="28" height="31" rx="4.5" fill="#FFFFFF" />
          <rect x="14.5" y="9.2" width="9.5" height="2.4" rx="1.2" fill="#0B1F3A" />
          <circle cx="29.5" cy="10.4" r="1.4" fill="#38BDF8" />
          <circle cx="34" cy="10.4" r="1.4" fill="#0B1F3A" />
          <line x1="11" y1="14.2" x2="39" y2="14.2" stroke="#0B1F3A" stroke-width="1.4" />
          <circle cx="25" cy="25.5" r="8.6" fill="#0B1F3A" />
          <circle cx="25" cy="25.5" r="6.4" stroke="#FFFFFF" stroke-width="1.6" fill="none" />
          <path d="M19.4 26.2C20.9 24.7 22.8 24.7 24.4 25.9C26 27.1 28.1 27.1 30.6 25.4C30.4 28.8 28 31.3 25 31.3C22 31.3 19.7 29.1 19.4 26.2Z" fill="#38BDF8" />
          <path d="M7 33.5C11.5 40.5 21.5 42.5 31.5 39C36.5 37.2 40.5 34.5 43.5 31.5C39.2 38.2 31.5 43.5 22 43.5C14.5 43.5 9.2 39.8 7 33.5Z" fill="#38BDF8" />
        </svg>
        <div>
          <div class="brand-title">URBAN <span>WASH</span></div>
          <div class="tagline">${escapeHtml(BUSINESS_TAGLINE)}</div>
        </div>
      </div>
      <div class="receipt-meta">
        OFFICIAL DIGITAL RECEIPT
        <strong>${escapeHtml(receipt.orderCode)}</strong>
      </div>
    </div>

    <div class="body">
      <div class="status-bar">
        <div>
          <strong>Issued:</strong> ${escapeHtml(formatOrderTimestamp(receipt.placedAt))} &nbsp;•&nbsp;
          <strong>Order Status:</strong> ${escapeHtml(statusLabel)}
        </div>
        <span class="badge">${escapeHtml(formatPaymentStatusLabel(receipt.paymentStatus))}</span>
      </div>

      <div class="grid">
        <div>
          <div class="label">Customer Details</div>
          <div><strong>${escapeHtml(receipt.customerName)}</strong></div>
          <div>${escapeHtml(receipt.customerPhone)}</div>
          <div>${escapeHtml(receipt.pickupAddress)}</div>
        </div>
        <div>
          <div class="label">Pickup &amp; Payment</div>
          <div><strong>${escapeHtml(formatOrderDate(receipt.pickupDate))}</strong></div>
          <div>${escapeHtml(receipt.pickupTimeSlot)}</div>
          <div>
            ${escapeHtml(formatPaymentMethodLabel(receipt.paymentMethod))}
            ${receipt.mpesaReference ? ` • Ref: <strong>${escapeHtml(receipt.mpesaReference)}</strong>` : ""}
          </div>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Service</th>
            <th class="num">Qty</th>
            <th class="num">Unit Price</th>
            <th class="num">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>

      <div class="totals">
        <div class="totals-row">
          <span>Subtotal</span>
          <span>${escapeHtml(formatKsh(receipt.subtotal))}</span>
        </div>
        ${
          receipt.discountAmount > 0
            ? `<div class="totals-row discount">
                <span>Bulk Discount</span>
                <span>-${escapeHtml(formatKsh(receipt.discountAmount))}</span>
              </div>`
            : ""
        }
        <div class="totals-row free">
          <span>Pickup &amp; Delivery</span>
          <span>FREE (KSh 0)</span>
        </div>
        <div class="totals-row grand">
          <span>${receipt.paymentStatus === "paid" ? "Total Paid" : "Total Due"}</span>
          <span>${escapeHtml(formatKsh(receipt.totalAmount))}</span>
        </div>
      </div>

      ${
        receipt.specialInstructions
          ? `<div class="notes"><strong>Special Instructions:</strong> ${escapeHtml(receipt.specialInstructions)}</div>`
          : ""
      }
    </div>

    <div class="footer">
      <span>Call / WhatsApp: <strong>${escapeHtml(BUSINESS_PHONE_DISPLAY)}</strong> • ${escapeHtml(BUSINESS_EMAIL)}</span>
      <span>Thank you for choosing ${escapeHtml(BUSINESS_NAME)}!</span>
    </div>
  </div>
  <script>
    window.addEventListener("load", function () {
      setTimeout(function () { window.print(); }, 250);
    });
  </script>
</body>
</html>`;
}
