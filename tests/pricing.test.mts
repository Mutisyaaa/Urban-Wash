import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateOrderPricing,
  formatKsh,
  formatOrderDate,
  formatOrderTimestamp,
} from "../lib/pricing.ts";
import type { ServiceRow } from "../lib/types/database.ts";

const LAUNDRY_SERVICE: ServiceRow = {
  id: 1,
  slug: "laundry-by-weight",
  name: "Laundry (by weight)",
  description: "Everyday wash, dry, and fold.",
  subtitle: "Discount KSh 180/kg (10kg+)",
  pricing_unit: "kg",
  unit_price: 200,
  bulk_threshold: 10,
  bulk_unit_price: 180,
  price_label: "KSh 200/kg",
  icon_key: "washing-machine",
  is_active: true,
  sort_order: 1,
  created_at: "2026-11-19T00:00:00Z",
};

const DUVET_SERVICE: ServiceRow = {
  id: 3,
  slug: "duvet-wash-dry",
  name: "Duvet Wash & Dry",
  description: "Bedding clean.",
  subtitle: "4x6 Duvet = KSh 700",
  pricing_unit: "item",
  unit_price: 500,
  bulk_threshold: null,
  bulk_unit_price: null,
  price_label: "From KSh 500",
  icon_key: "bed",
  is_active: true,
  sort_order: 3,
  created_at: "2026-11-19T00:00:00Z",
};

const STAIN_SERVICE: ServiceRow = {
  id: 6,
  slug: "stain-removal",
  name: "Stain Removal",
  description: "Targeted treatment.",
  subtitle: "extra charge",
  pricing_unit: "item",
  unit_price: 200,
  bulk_threshold: null,
  bulk_unit_price: null,
  price_label: "KSh 200+",
  icon_key: "sparkles",
  is_active: true,
  sort_order: 6,
  created_at: "2026-11-19T00:00:00Z",
};

test("calculateOrderPricing applies standard kg pricing below 10kg", () => {
  const res = calculateOrderPricing({
    service: LAUNDRY_SERVICE,
    quantity: 5,
  });

  assert.equal(res.effectiveUnitPrice, 200);
  assert.equal(res.subtotal, 1000);
  assert.equal(res.discountAmount, 0);
  assert.equal(res.total, 1000);
  assert.equal(res.discountApplied, false);
  assert.equal(res.variantLabel, null);
});

test("calculateOrderPricing applies 10kg+ bulk discount automatically", () => {
  const res = calculateOrderPricing({
    service: LAUNDRY_SERVICE,
    quantity: 12,
  });

  assert.equal(res.baseUnitPrice, 200);
  assert.equal(res.effectiveUnitPrice, 180);
  assert.equal(res.regularLineTotal, 2400);
  assert.equal(res.actualLineTotal, 2160);
  assert.equal(res.discountAmount, 240);
  assert.equal(res.total, 2160);
  assert.equal(res.discountApplied, true);
  assert.equal(res.variantLabel, "10kg+ Bulk Rate");
});

test("calculateOrderPricing handles duvet sizes 3x6, 4x6, 5x6 and stain add-on", () => {
  const threeBySix = calculateOrderPricing({
    service: DUVET_SERVICE,
    quantity: 1,
    duvetSize: "3x6",
  });
  assert.equal(threeBySix.total, 500);
  assert.equal(threeBySix.variantLabel, "3x6 Duvet");

  const fiveBySixWithStain = calculateOrderPricing({
    service: DUVET_SERVICE,
    quantity: 2,
    duvetSize: "5x6",
    addStainRemoval: true,
    stainRemovalPrice: 200,
  });
  assert.equal(fiveBySixWithStain.regularLineTotal, 1800);
  assert.equal(fiveBySixWithStain.addonTotal, 200);
  assert.equal(fiveBySixWithStain.total, 2000);
  assert.equal(fiveBySixWithStain.variantLabel, "5x6 Duvet");
});

test("calculateOrderPricing does not double-charge stain removal on stain-removal service", () => {
  const res = calculateOrderPricing({
    service: STAIN_SERVICE,
    quantity: 2,
    addStainRemoval: true,
    stainRemovalPrice: 200,
  });
  assert.equal(res.addonTotal, 0);
  assert.equal(res.total, 400);
});

test("calculateOrderPricing clamps negative or non-finite quantities to zero", () => {
  const neg = calculateOrderPricing({ service: LAUNDRY_SERVICE, quantity: -5 });
  const nan = calculateOrderPricing({
    service: LAUNDRY_SERVICE,
    quantity: Number.NaN,
  });
  assert.equal(neg.total, 0);
  assert.equal(nan.total, 0);
});

test("formatting helpers render KSh and safe fallbacks", () => {
  assert.equal(formatKsh(1250), "KSh 1,250");
  assert.equal(formatKsh(null), "KSh 0");
  assert.equal(formatOrderTimestamp(null), "Pending");
  assert.equal(formatOrderTimestamp("invalid-date"), "Pending");
  assert.equal(formatOrderDate(null), "—");
  assert.equal(formatOrderDate("not-a-date"), "not-a-date");
});

test("calculateOrderPricing handles shoe cleaning at KSh 250/pair and couch cleaning at KSh 700/seat", () => {
  const shoeService: ServiceRow = {
    id: 5,
    slug: "shoe-cleaning",
    name: "Shoe Cleaning",
    description: "Deep shoe restoration.",
    subtitle: "per pair",
    pricing_unit: "pair",
    unit_price: 250,
    bulk_threshold: null,
    bulk_unit_price: null,
    price_label: "KSh 250/pair",
    icon_key: "footprints",
    is_active: true,
    sort_order: 5,
    created_at: "2026-11-19T00:00:00Z",
  };

  const couchService: ServiceRow = {
    id: 7,
    slug: "couch-cleaning",
    name: "Couch Cleaning",
    description: "Deep upholstery steam cleaning.",
    subtitle: "per seat",
    pricing_unit: "seat",
    unit_price: 700,
    bulk_threshold: null,
    bulk_unit_price: null,
    price_label: "KSh 700/seat",
    icon_key: "sofa",
    is_active: true,
    sort_order: 6,
    created_at: "2026-12-04T00:00:00Z",
  };

  const shoes = calculateOrderPricing({ service: shoeService, quantity: 3 });
  assert.equal(shoes.effectiveUnitPrice, 250);
  assert.equal(shoes.total, 750);

  const couch = calculateOrderPricing({ service: couchService, quantity: 5 });
  assert.equal(couch.effectiveUnitPrice, 700);
  assert.equal(couch.total, 3500);
});
