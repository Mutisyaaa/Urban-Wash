import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { OrderStatus } from "@/lib/pricing";
import {
  ACTIVE_ORDER_STATUSES,
  ALL_ADMIN_PERMISSIONS,
  getFirstAllowedAdminPath,
  hasAdminPermission,
  type AdminContext,
  type AdminPermission,
} from "@/lib/admin/constants";
import type {
  NotificationRow,
  ProfileRow,
  ServiceRow,
} from "@/lib/types/database";
import type { OrderWithItems } from "@/lib/types/orders";

/**
 * Verifies the active session and loads admin profile + lightweight nav counts.
 * Redirects unauthenticated visitors to /login?next=/admin.
 */
export async function requireAdminContext(): Promise<AdminContext> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/admin");
  }

  const { data: profileData } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  const profile: ProfileRow = profileData ?? {
    id: user.id,
    full_name: (user.user_metadata?.full_name as string) ?? "",
    email: user.email ?? "",
    phone: null,
    default_address: null,
    role: "customer",
    is_main_admin: false,
    admin_permissions: [...ALL_ADMIN_PERMISSIONS],
    avatar_url: null,
    email_notifications: true,
    sms_notifications: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  if (profile.role !== "admin") {
    return {
      profile,
      counts: {
        activeOrdersCount: 0,
        unassignedCount: 0,
        pendingPaymentsCount: 0,
        unreadNotificationsCount: 0,
      },
    };
  }

  const [{ data: activeOrders }, { count: unreadNotifCount }] =
    await Promise.all([
      supabase
        .from("orders")
        .select("id, status, rider_id, payment_status")
        .neq("status", "cancelled"),
      supabase
        .from("notifications")
        .select("*", { count: "exact", head: true })
        .eq("is_read", false),
    ]);

  const rows = activeOrders ?? [];
  const activeRows = rows.filter((r) =>
    ACTIVE_ORDER_STATUSES.includes(r.status as OrderStatus)
  );

  return {
    profile,
    counts: {
      activeOrdersCount: activeRows.length,
      unassignedCount: activeRows.filter((r) => !r.rider_id).length,
      pendingPaymentsCount: rows.filter((r) => r.payment_status === "pending")
        .length,
      unreadNotificationsCount: unreadNotifCount ?? 0,
    },
  };
}

/**
 * Enforces granular module access for non-main admins.
 * Main Admins automatically pass every permission check.
 */
export async function requireAdminPermission(
  permission: AdminPermission
): Promise<AdminContext> {
  const ctx = await requireAdminContext();
  if (ctx.profile.role === "admin" && !hasAdminPermission(ctx.profile, permission)) {
    redirect(getFirstAllowedAdminPath(ctx.profile));
  }
  return ctx;
}

/**
 * Fetches full operational datasets for Admin Console pages in parallel.
 */
export async function getAdminOperationsData(): Promise<{
  orders: OrderWithItems[];
  services: ServiceRow[];
  profiles: ProfileRow[];
  notifications: NotificationRow[];
}> {
  const supabase = await createClient();

  const [
    { data: ordersData },
    { data: servicesData },
    { data: profilesData },
    { data: notificationsData },
  ] = await Promise.all([
    supabase
      .from("orders")
      .select("*, order_items(*)")
      .order("created_at", { ascending: false }),
    supabase
      .from("services")
      .select("*")
      .order("sort_order", { ascending: true }),
    supabase
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("notifications")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  return {
    orders: (ordersData ?? []) as unknown as OrderWithItems[],
    services: servicesData ?? [],
    profiles: profilesData ?? [],
    notifications: notificationsData ?? [],
  };
}
