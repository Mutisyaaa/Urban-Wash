import type { OrderStatus } from "../pricing.ts";

export const RIDER_NEXT_STAGE: Partial<
  Record<OrderStatus, { next: OrderStatus; label: string }>
> = {
  order_placed: { next: "picked_up", label: "Confirm Picked Up" },
  picked_up: { next: "in_cleaning", label: "Dropped at Studio" },
  in_cleaning: { next: "out_for_delivery", label: "Start Delivery Run" },
  out_for_delivery: { next: "delivered", label: "Complete Delivery" },
};

/**
 * Normalizes Kenyan local/international phone numbers into a wa.me deep link.
 * Supports 07..., 01..., 254..., and +254... formats.
 */
export function formatKenyaWhatsAppUrl(
  phone: string,
  message?: string
): string | null {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return null;

  let normalized = "";
  if (digits.startsWith("254") && digits.length === 12) {
    normalized = digits;
  } else if (
    (digits.startsWith("07") || digits.startsWith("01")) &&
    digits.length === 10
  ) {
    normalized = `254${digits.slice(1)}`;
  } else if (
    (digits.startsWith("7") || digits.startsWith("1")) &&
    digits.length === 9
  ) {
    normalized = `254${digits}`;
  } else if (digits.length >= 9 && digits.length <= 15) {
    normalized = digits;
  } else {
    return null;
  }

  const base = `https://wa.me/${normalized}`;
  if (message && message.trim()) {
    return `${base}?text=${encodeURIComponent(message.trim())}`;
  }
  return base;
}

/**
 * Builds a Google Maps search URL for rider turn-by-turn lookup.
 */
export function buildGoogleMapsUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    address.trim()
  )}`;
}
