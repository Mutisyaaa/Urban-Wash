import test from "node:test";
import assert from "node:assert/strict";
import { buildOrdersCsv, NEXT_ORDER_STAGE } from "../lib/admin/constants.ts";
import {
  buildGoogleMapsUrl,
  formatKenyaWhatsAppUrl,
  RIDER_NEXT_STAGE,
} from "../lib/rider/helpers.ts";
import type { ProfileRow } from "../lib/types/database.ts";
import type { OrderWithItems } from "../lib/types/orders.ts";

test("formatKenyaWhatsAppUrl normalizes Kenyan numbers across formats", () => {
  assert.equal(
    formatKenyaWhatsAppUrl("0712 345 678"),
    "https://wa.me/254712345678"
  );
  assert.equal(
    formatKenyaWhatsAppUrl("+254 700 123 456"),
    "https://wa.me/254700123456"
  );
  assert.equal(
    formatKenyaWhatsAppUrl("0110 222 333", "Hello!"),
    "https://wa.me/254110222333?text=Hello!"
  );
  assert.equal(formatKenyaWhatsAppUrl(""), null);
  assert.equal(formatKenyaWhatsAppUrl("123"), null);
});

test("buildGoogleMapsUrl encodes address query safely", () => {
  assert.equal(
    buildGoogleMapsUrl("Apt 4B, Westlands, Nairobi"),
    "https://www.google.com/maps/search/?api=1&query=Apt%204B%2C%20Westlands%2C%20Nairobi"
  );
});

test("stage progression maps stay consistent for admin and rider workflows", () => {
  assert.equal(NEXT_ORDER_STAGE.order_placed?.next, "picked_up");
  assert.equal(NEXT_ORDER_STAGE.out_for_delivery?.next, "delivered");
  assert.equal(NEXT_ORDER_STAGE.delivered, undefined);

  assert.equal(RIDER_NEXT_STAGE.order_placed?.next, "picked_up");
  assert.equal(RIDER_NEXT_STAGE.picked_up?.next, "in_cleaning");
  assert.equal(RIDER_NEXT_STAGE.in_cleaning?.next, "out_for_delivery");
  assert.equal(RIDER_NEXT_STAGE.out_for_delivery?.next, "delivered");
});

test("buildOrdersCsv escapes commas and quotes per RFC-4180", () => {
  const rider: ProfileRow = {
    id: "rider-1",
    full_name: "John Rider",
    email: "john@urbanwash.co.ke",
    phone: "+254711111111",
    default_address: null,
    role: "rider",
    is_main_admin: false,
    admin_permissions: [],
    avatar_url: null,
    email_notifications: true,
    sms_notifications: true,
    created_at: "2026-11-19T00:00:00Z",
    updated_at: "2026-11-19T00:00:00Z",
  };

  const sampleOrder: OrderWithItems = {
    id: 1,
    order_code: "UW12345",
    user_id: null,
    rider_id: "rider-1",
    status: "in_cleaning",
    pickup_date: "2026-11-23",
    pickup_time_slot: "11:00 AM - 02:00 PM",
    pickup_address: 'Apt 4B, "Ring Road", Westlands',
    customer_name: "Kamau, Charles",
    customer_phone: "0712345678",
    special_instructions: null,
    payment_method: "mpesa",
    payment_status: "paid",
    mpesa_phone: "0712345678",
    mpesa_reference: "UBW991A",
    subtotal: 1000,
    discount_amount: 0,
    total_amount: 1000,
    placed_at: "2026-11-23T08:00:00Z",
    picked_up_at: null,
    in_cleaning_at: null,
    out_for_delivery_at: null,
    delivered_at: null,
    customer_confirmed_at: null,
    is_demo: false,
    created_at: "2026-11-23T08:00:00Z",
    updated_at: "2026-11-23T08:00:00Z",
    order_items: [
      {
        id: 10,
        order_id: 1,
        service_id: 1,
        service_name: "Laundry (by weight)",
        variant_label: null,
        quantity: 5,
        unit_label: "kg",
        unit_price: 200,
        line_total: 1000,
        created_at: "2026-11-23T08:00:00Z",
      },
    ],
  };

  const csv = buildOrdersCsv([sampleOrder], { "rider-1": rider });
  const lines = csv.split("\r\n");
  assert.equal(lines.length, 2);
  assert.ok(lines[1].includes('"Kamau, Charles"'));
  assert.ok(lines[1].includes('"Apt 4B, ""Ring Road"", Westlands"'));
  assert.ok(lines[1].includes("John Rider"));
});
