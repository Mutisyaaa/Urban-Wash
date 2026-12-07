import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPrintableReceiptHtml,
  buildReceiptWhatsAppUrl,
  formatReceiptPlainText,
  orderToReceiptData,
  type ReceiptData,
} from "../lib/receipt.ts";
import type { OrderWithItems } from "../lib/types/orders.ts";

const SAMPLE_ORDER: OrderWithItems = {
  id: 42,
  order_code: "UW12399",
  user_id: null,
  rider_id: null,
  status: "order_placed",
  pickup_date: "2026-12-08",
  pickup_time_slot: "11:00 AM - 02:00 PM",
  pickup_address: "Westlands, Nairobi",
  customer_name: "Grace Wanjiku",
  customer_phone: "0712 345 678",
  special_instructions: "Call at the gate",
  payment_method: "mpesa",
  payment_status: "paid",
  mpesa_phone: "0712 345 678",
  mpesa_reference: "MPESA998877",
  subtotal: 3500,
  discount_amount: 0,
  total_amount: 3500,
  placed_at: "2026-12-07T15:00:00Z",
  picked_up_at: null,
  in_cleaning_at: null,
  out_for_delivery_at: null,
  delivered_at: null,
  customer_confirmed_at: null,
  is_demo: false,
  created_at: "2026-12-07T15:00:00Z",
  updated_at: "2026-12-07T15:00:00Z",
  order_items: [
    {
      id: 101,
      order_id: 42,
      service_id: 7,
      service_name: "Couch Cleaning",
      variant_label: null,
      quantity: 5,
      unit_label: "seat",
      unit_price: 700,
      line_total: 3500,
      created_at: "2026-12-07T15:00:00Z",
    },
  ],
};

test("orderToReceiptData maps order and line items accurately", () => {
  const receipt: ReceiptData = orderToReceiptData(SAMPLE_ORDER);
  assert.equal(receipt.orderCode, "UW12399");
  assert.equal(receipt.totalAmount, 3500);
  assert.equal(receipt.mpesaReference, "MPESA998877");
  assert.equal(receipt.items.length, 1);
  assert.equal(receipt.items[0].serviceName, "Couch Cleaning");
  assert.equal(receipt.items[0].quantity, 5);
  assert.equal(receipt.items[0].unitLabel, "seat");
});

test("formatReceiptPlainText includes code, items, M-Pesa ref, and contact info", () => {
  const receipt = orderToReceiptData(SAMPLE_ORDER);
  const text = formatReceiptPlainText(receipt);
  assert.match(text, /UW12399/);
  assert.match(text, /Couch Cleaning/);
  assert.match(text, /5 seats × KSh 700 = KSh 3,500/);
  assert.match(text, /MPESA998877/);
  assert.match(text, /0118 290 688/);
  assert.match(text, /Urbanglobal05@gmail\.com/);
});

test("buildReceiptWhatsAppUrl normalizes Kenyan numbers and encodes receipt text", () => {
  const receipt = orderToReceiptData(SAMPLE_ORDER);
  const direct = buildReceiptWhatsAppUrl(receipt, "0712 345 678");
  assert.ok(direct.startsWith("https://wa.me/254712345678?text="));

  const generic = buildReceiptWhatsAppUrl(receipt);
  assert.ok(generic.startsWith("https://wa.me/?text="));
});

test("buildPrintableReceiptHtml escapes HTML and renders receipt details", () => {
  const receipt = orderToReceiptData({
    ...SAMPLE_ORDER,
    special_instructions: "<script>alert(1)</script> Handle with care",
  });
  const html = buildPrintableReceiptHtml(receipt);
  assert.ok(!html.includes("<script>alert(1)</script>"));
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.ok(html.includes("UW12399"));
  assert.ok(html.includes("KSh 3,500"));
});
