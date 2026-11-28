import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ACTIVE_ORDER_STATUSES } from "@/lib/admin/constants";
import type { OrderStatus } from "@/lib/pricing";
import type { NotificationRow, ProfileRow } from "@/lib/types/database";
import type { OrderWithItems } from "@/lib/types/orders";

export interface RiderNavCounts {
  activeRuns: number;
  codPendingCount: number;
  unreadNotificationsCount: number;
}

export interface RiderContext {
  profile: ProfileRow;
  allowed: boolean;
  counts: RiderNavCounts;
}

export async function requireRiderContext(): Promise<RiderContext> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/rider");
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
    admin_permissions: [],
    avatar_url: null,
    email_notifications: true,
    sms_notifications: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const allowed = profile.role === "rider" || profile.role === "admin";
  if (!allowed) {
    return {
      profile,
      allowed: false,
      counts: {
        activeRuns: 0,
        codPendingCount: 0,
        unreadNotificationsCount: 0,
      },
    };
  }

  const [{ data: assignedOrders }, { count: unreadCount }] = await Promise.all([
    supabase
      .from("orders")
      .select("id, status, payment_status")
      .eq("rider_id", profile.id)
      .neq("status", "cancelled"),
    supabase
      .from("notifications")
      .select("*", { count: "exact", head: true })
      .eq("user_id", profile.id)
      .eq("is_read", false),
  ]);

  const rows = assignedOrders ?? [];
  const activeRows = rows.filter((o) =>
    ACTIVE_ORDER_STATUSES.includes(o.status as OrderStatus)
  );

  return {
    profile,
    allowed: true,
    counts: {
      activeRuns: activeRows.length,
      codPendingCount: activeRows.filter((o) => o.payment_status === "pending")
        .length,
      unreadNotificationsCount: unreadCount ?? 0,
    },
  };
}

export async function getRiderOperationsData(riderId: string): Promise<{
  orders: OrderWithItems[];
  notifications: NotificationRow[];
}> {
  const supabase = await createClient();
  const [{ data: ordersData }, { data: notificationsData }] = await Promise.all([
    supabase
      .from("orders")
      .select("*, order_items(*)")
      .eq("rider_id", riderId)
      .order("pickup_date", { ascending: true })
      .order("created_at", { ascending: false }),
    supabase
      .from("notifications")
      .select("*")
      .eq("user_id", riderId)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  return {
    orders: (ordersData ?? []) as unknown as OrderWithItems[],
    notifications: notificationsData ?? [],
  };
}
