"use client";

import React, { useId, useMemo, useState } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  calculateOrderPricing,
  DUVET_PRICES,
  formatKsh,
  PICKUP_TIME_SLOTS,
  type DuvetSize,
} from "@/lib/pricing";
import { AdminModalDialog } from "@/components/admin/AdminModalDialog";
import type { Database, ProfileRow, ServiceRow } from "@/lib/types/database";

export function AdminCreateOrderDialog({
  open,
  services,
  profiles,
  riders,
  onClose,
  onCreated,
}: {
  open: boolean;
  services: ServiceRow[];
  profiles: ProfileRow[];
  riders: ProfileRow[];
  onClose: () => void;
  onCreated: (orderCode: string) => Promise<void> | void;
}) {
  const titleId = useId();
  const activeServices = useMemo(
    () => services.filter((s) => s.is_active),
    [services]
  );

  const todayIso = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(d.getDate()).padStart(2, "0")}`;
  }, []);

  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [pickupAddress, setPickupAddress] = useState("");
  const [serviceSlug, setServiceSlug] = useState(
    activeServices[0]?.slug ?? "laundry-by-weight"
  );
  const [quantity, setQuantity] = useState<number>(5);
  const [duvetSize, setDuvetSize] = useState<DuvetSize>("4x6");
  const [addStainRemoval, setAddStainRemoval] = useState(false);
  const [pickupDate, setPickupDate] = useState(todayIso);
  const [timeSlot, setTimeSlot] = useState<string>(PICKUP_TIME_SLOTS[0]);
  const [riderId, setRiderId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<
    "mpesa" | "cash_on_delivery" | "card"
  >("mpesa");
  const [paymentStatus, setPaymentStatus] = useState<"pending" | "paid">(
    "pending"
  );
  const [mpesaRef, setMpesaRef] = useState("");
  const [specialInstructions, setSpecialInstructions] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedService =
    activeServices.find((s) => s.slug === serviceSlug) ?? activeServices[0];
  const stainService = services.find((s) => s.slug === "stain-removal");
  const stainPrice = stainService ? Number(stainService.unit_price) : 200;

  const pricing = useMemo(() => {
    if (!selectedService) return null;
    return calculateOrderPricing({
      service: selectedService,
      quantity,
      duvetSize,
      addStainRemoval,
      stainRemovalPrice: stainPrice,
    });
  }, [selectedService, quantity, duvetSize, addStainRemoval, stainPrice]);

  const handleSelectProfile = (userId: string) => {
    setSelectedUserId(userId);
    if (!userId) return;
    const match = profiles.find((p) => p.id === userId);
    if (match) {
      if (match.full_name) setCustomerName(match.full_name);
      if (match.phone) setCustomerPhone(match.phone);
      if (match.default_address) setPickupAddress(match.default_address);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedService || !pricing) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const supabase = createClient();
      const { data: orderRow, error: orderErr } = await supabase
        .from("orders")
        .insert({
          user_id: selectedUserId || null,
          rider_id: riderId || null,
          status: "order_placed",
          pickup_date: pickupDate,
          pickup_time_slot: timeSlot,
          pickup_address: pickupAddress.trim(),
          customer_name: customerName.trim(),
          customer_phone: customerPhone.trim(),
          special_instructions: specialInstructions.trim() || null,
          payment_method: paymentMethod,
          payment_status: paymentStatus,
          mpesa_phone:
            paymentMethod === "mpesa" ? customerPhone.trim() : null,
          mpesa_reference: mpesaRef.trim() || null,
          subtotal: pricing.subtotal,
          discount_amount: pricing.discountAmount,
          total_amount: pricing.total,
        })
        .select("*")
        .single();

      if (orderErr || !orderRow) {
        setErrorMsg(orderErr?.message ?? "Failed to create order.");
        return;
      }

      const itemsToInsert: Database["public"]["Tables"]["order_items"]["Insert"][] = [
        {
          order_id: orderRow.id,
          service_id: selectedService.id,
          service_name: selectedService.name,
          variant_label: pricing.variantLabel,
          quantity,
          unit_label: selectedService.pricing_unit,
          unit_price: pricing.effectiveUnitPrice,
          line_total: pricing.actualLineTotal,
        },
      ];

      if (pricing.addonTotal > 0) {
        itemsToInsert.push({
          order_id: orderRow.id,
          service_id: stainService?.id ?? null,
          service_name: stainService?.name ?? "Stain Removal",
          variant_label: "Pre-treatment add-on",
          quantity: 1,
          unit_label: "item",
          unit_price: pricing.addonTotal,
          line_total: pricing.addonTotal,
        });
      }

      const { error: itemsErr } = await supabase
        .from("order_items")
        .insert(itemsToInsert);

      if (itemsErr) {
        setErrorMsg(itemsErr.message);
        return;
      }

      setCustomerName("");
      setCustomerPhone("");
      setPickupAddress("");
      setMpesaRef("");
      setSpecialInstructions("");
      setSelectedUserId("");
      setRiderId("");
      await onCreated(orderRow.order_code);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdminModalDialog open={open} onClose={onClose} labelledBy={titleId} wide>
      <div className="divide-y divide-slate-200">
        <div className="flex items-center justify-between bg-gradient-to-r from-[#EFF6FF] via-[#F5F8FC] to-white px-6 py-4 text-[#0B1F3A]">
          <div>
            <h2 id={titleId} className="text-lg font-extrabold">
              Log Walk-in / Phone Order
            </h2>
            <p className="text-xs text-slate-500">
              Create an order directly in Supabase and optionally assign a rider.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create order modal"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-[#0B1F3A]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800"
            >
              {errorMsg}
            </div>
          )}

          {/* Customer Account or Guest */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="create-order-profile"
                className="mb-1 block text-xs font-bold text-slate-600"
              >
                Customer Account
              </label>
              <select
                id="create-order-profile"
                value={selectedUserId}
                onChange={(e) => handleSelectProfile(e.target.value)}
                className="uw-input py-2 text-sm"
              >
                <option value="">Walk-in / Phone Guest (No Account)</option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name || p.email} ({p.email})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="create-order-name"
                className="mb-1 block text-xs font-bold text-slate-600"
              >
                Customer Name
              </label>
              <input
                id="create-order-name"
                type="text"
                required
                placeholder="e.g. Amina Hassan"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="uw-input py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="create-order-phone"
                className="mb-1 block text-xs font-bold text-slate-600"
              >
                Customer Phone
              </label>
              <input
                id="create-order-phone"
                type="tel"
                required
                placeholder="0712 345 678"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="uw-input py-2 text-sm"
              />
            </div>
          </div>

          {/* Service + Quantity */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="create-order-service"
                className="mb-1 block text-xs font-bold text-slate-600"
              >
                Service
              </label>
              <select
                id="create-order-service"
                value={serviceSlug}
                onChange={(e) => {
                  const slug = e.target.value;
                  setServiceSlug(slug);
                  setQuantity(slug === "laundry-by-weight" ? 5 : 1);
                  if (slug === "stain-removal") setAddStainRemoval(false);
                }}
                className="uw-input py-2 text-sm"
              >
                {activeServices.map((s) => (
                  <option key={s.slug} value={s.slug}>
                    {s.name} ({s.price_label})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="create-order-qty"
                className="mb-1 block text-xs font-bold text-slate-600"
              >
                Qty ({selectedService?.pricing_unit ?? "unit"})
              </label>
              <input
                id="create-order-qty"
                type="number"
                min={0.5}
                max={200}
                step={selectedService?.pricing_unit === "kg" ? "0.5" : "1"}
                required
                value={quantity}
                onChange={(e) =>
                  setQuantity(Math.max(0.5, Number(e.target.value) || 1))
                }
                className="uw-input py-2 text-sm font-bold tabular-nums"
              />
            </div>
          </div>

          {selectedService?.slug === "duvet-wash-dry" && (
            <div className="grid grid-cols-3 gap-2">
              {(["3x6", "4x6", "5x6"] as DuvetSize[]).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setDuvetSize(sz)}
                  className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                    duvetSize === sz
                      ? "border-[#1B75FF] bg-blue-50 text-[#1B75FF]"
                      : "border-slate-200 text-slate-600"
                  }`}
                >
                  {sz} ({formatKsh(DUVET_PRICES[sz])})
                </button>
              ))}
            </div>
          )}

          {selectedService?.slug !== "stain-removal" && (
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold">
              <span className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={addStainRemoval}
                  onChange={(e) => setAddStainRemoval(e.target.checked)}
                  className="h-4 w-4 rounded"
                />
                Include Stain Removal Pre-Treatment
              </span>
              <span className="font-bold text-[#1B75FF]">
                +{formatKsh(stainPrice)}
              </span>
            </label>
          )}

          {/* Pickup & Rider */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="create-order-date"
                className="mb-1 block text-xs font-bold text-slate-600"
              >
                Pickup Date
              </label>
              <input
                id="create-order-date"
                type="date"
                required
                value={pickupDate}
                onChange={(e) => setPickupDate(e.target.value)}
                className="uw-input py-2 text-xs"
              />
            </div>

            <div>
              <label
                htmlFor="create-order-slot"
                className="mb-1 block text-xs font-bold text-slate-600"
              >
                Time Slot
              </label>
              <select
                id="create-order-slot"
                value={timeSlot}
                onChange={(e) => setTimeSlot(e.target.value)}
                className="uw-input py-2 text-xs"
              >
                {PICKUP_TIME_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="create-order-rider"
                className="mb-1 block text-xs font-bold text-slate-600"
              >
                Assign Rider
              </label>
              <select
                id="create-order-rider"
                value={riderId}
                onChange={(e) => setRiderId(e.target.value)}
                className="uw-input py-2 text-xs"
              >
                <option value="">Unassigned</option>
                {riders.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.full_name || r.email}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="create-order-address"
              className="mb-1 block text-xs font-bold text-slate-600"
            >
              Pickup Address / Neighborhood
            </label>
            <input
              id="create-order-address"
              type="text"
              required
              placeholder="e.g. Kilimani, Wood Avenue Apt 3C"
              value={pickupAddress}
              onChange={(e) => setPickupAddress(e.target.value)}
              className="uw-input py-2 text-sm"
            />
          </div>

          {/* Payment */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="create-order-pay-method"
                className="mb-1 block text-xs font-bold text-slate-600"
              >
                Payment Method
              </label>
              <select
                id="create-order-pay-method"
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(
                    e.target.value as "mpesa" | "cash_on_delivery" | "card"
                  )
                }
                className="uw-input py-2 text-xs font-semibold"
              >
                <option value="mpesa">M-Pesa</option>
                <option value="cash_on_delivery">Cash on Delivery</option>
                <option value="card">Card</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="create-order-pay-status"
                className="mb-1 block text-xs font-bold text-slate-600"
              >
                Payment Status
              </label>
              <select
                id="create-order-pay-status"
                value={paymentStatus}
                onChange={(e) =>
                  setPaymentStatus(e.target.value as "pending" | "paid")
                }
                className="uw-input py-2 text-xs font-semibold"
              >
                <option value="pending">Pending</option>
                <option value="paid">Paid</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="create-order-mpesa-ref"
                className="mb-1 block text-xs font-bold text-slate-600"
              >
                M-Pesa Ref (Optional)
              </label>
              <input
                id="create-order-mpesa-ref"
                type="text"
                placeholder="e.g. UBW772X"
                value={mpesaRef}
                onChange={(e) => setMpesaRef(e.target.value)}
                className="uw-input py-2 text-xs uppercase"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="create-order-notes"
              className="mb-1 block text-xs font-bold text-slate-600"
            >
              Special Instructions (Optional)
            </label>
            <input
              id="create-order-notes"
              type="text"
              placeholder="Gate code, detergent preference..."
              value={specialInstructions}
              onChange={(e) => setSpecialInstructions(e.target.value)}
              className="uw-input py-2 text-sm"
            />
          </div>

          {pricing && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/60 px-4 py-3 text-xs">
              <div className="space-y-0.5 text-slate-600">
                <p>
                  Subtotal:{" "}
                  <strong className="tabular-nums">
                    {formatKsh(pricing.subtotal)}
                  </strong>
                  {pricing.discountAmount > 0 && (
                    <span className="ml-2 font-bold text-emerald-700 tabular-nums">
                      (-{formatKsh(pricing.discountAmount)} bulk discount)
                    </span>
                  )}
                </p>
                {pricing.variantLabel && (
                  <p className="text-[11px] font-semibold text-[#1B75FF]">
                    Rate: {pricing.variantLabel}
                  </p>
                )}
              </div>
              <div className="text-right">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Order Total
                </span>
                <span className="text-xl font-extrabold tabular-nums text-[#0B1F3A]">
                  {formatKsh(pricing.total)}
                </span>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedService}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B75FF] px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#145FD6] disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Create Order
            </button>
          </div>
        </form>
      </div>
    </AdminModalDialog>
  );
}
