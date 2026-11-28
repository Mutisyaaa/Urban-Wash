import type { OrderStatus } from "@/lib/pricing";
import type { ProfileRow } from "@/lib/types/database";
import type { OrderWithItems } from "@/lib/types/orders";

export type AdminPermission =
  | "overview"
  | "orders"
  | "services"
  | "users"
  | "notifications";

export const ALL_ADMIN_PERMISSIONS: ReadonlyArray<AdminPermission> = [
  "overview",
  "orders",
  "services",
  "users",
  "notifications",
];

export const ADMIN_PERMISSION_META: Record<
  AdminPermission,
  { label: string; shortLabel: string; description: string; href: string }
> = {
  overview: {
    label: "Operations Overview",
    shortLabel: "Overview",
    description: "Revenue KPIs, pipeline summary, and daily metrics",
    href: "/admin",
  },
  orders: {
    label: "Dispatch & Orders",
    shortLabel: "Orders",
    description: "Manage orders, stages, rider assignment, and payments",
    href: "/admin/orders",
  },
  services: {
    label: "Services & Pricing",
    shortLabel: "Services",
    description: "Edit KSh rates, bulk discounts, and active services",
    href: "/admin/services",
  },
  users: {
    label: "Riders & Customers",
    shortLabel: "Users",
    description: "View directory, rider workload, and customer spend",
    href: "/admin/users",
  },
  notifications: {
    label: "Broadcast & Alerts",
    shortLabel: "Alerts",
    description: "Send targeted alerts and view notification audit log",
    href: "/admin/notifications",
  },
};

export function hasAdminPermission(
  profile: Pick<ProfileRow, "role" | "is_main_admin" | "admin_permissions">,
  permission: AdminPermission
): boolean {
  if (profile.role !== "admin") return false;
  if (profile.is_main_admin) return true;
  return Array.isArray(profile.admin_permissions)
    ? profile.admin_permissions.includes(permission)
    : false;
}

export function getFirstAllowedAdminPath(
  profile: Pick<ProfileRow, "role" | "is_main_admin" | "admin_permissions">
): string {
  for (const perm of ALL_ADMIN_PERMISSIONS) {
    if (hasAdminPermission(profile, perm)) {
      return ADMIN_PERMISSION_META[perm].href;
    }
  }
  return "/admin/settings";
}

export interface AdminNavCounts {
  activeOrdersCount: number;
  unassignedCount: number;
  pendingPaymentsCount: number;
  unreadNotificationsCount: number;
}

export interface AdminContext {
  profile: ProfileRow;
  counts: AdminNavCounts;
}

export const ACTIVE_ORDER_STATUSES: ReadonlyArray<OrderStatus> = [
  "order_placed",
  "picked_up",
  "in_cleaning",
  "out_for_delivery",
];

export const NEXT_ORDER_STAGE: Partial<
  Record<OrderStatus, { next: OrderStatus; actionLabel: string }>
> = {
  order_placed: { next: "picked_up", actionLabel: "Mark Picked Up" },
  picked_up: { next: "in_cleaning", actionLabel: "Start Cleaning" },
  in_cleaning: { next: "out_for_delivery", actionLabel: "Dispatch Delivery" },
  out_for_delivery: { next: "delivered", actionLabel: "Mark Delivered" },
};

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Builds an RFC-4180 CSV string for the filtered orders list.
 */
export function buildOrdersCsv(
  orders: OrderWithItems[],
  profilesById: Record<string, ProfileRow>
): string {
  const headers = [
    "Order Code",
    "Status",
    "Customer",
    "Phone",
    "Address",
    "Pickup Date",
    "Time Slot",
    "Services Summary",
    "Payment Method",
    "Payment Status",
    "M-Pesa Ref",
    "Assigned Rider",
    "Subtotal (KSh)",
    "Discount (KSh)",
    "Total (KSh)",
    "Placed At",
  ];

  const rows = orders.map((order) => {
    const rider = order.rider_id ? profilesById[order.rider_id] : undefined;
    const riderName = rider ? rider.full_name || rider.email : "Unassigned";
    const servicesSummary = order.order_items
      .map(
        (item) =>
          `${item.service_name}${item.variant_label ? ` (${item.variant_label})` : ""} x${item.quantity} ${item.unit_label}`
      )
      .join(" | ");

    return [
      order.order_code,
      order.status,
      order.customer_name,
      order.customer_phone,
      order.pickup_address,
      order.pickup_date,
      order.pickup_time_slot,
      servicesSummary,
      order.payment_method,
      order.payment_status,
      order.mpesa_reference ?? "",
      riderName,
      order.subtotal,
      order.discount_amount,
      order.total_amount,
      order.placed_at,
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  return [headers.map(escapeCsvCell).join(","), ...rows].join("\r\n");
}
