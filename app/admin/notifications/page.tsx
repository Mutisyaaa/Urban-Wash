import type { Metadata } from "next";
import {
  getAdminOperationsData,
  requireAdminPermission,
} from "@/lib/admin/queries";
import { AdminNotificationsClient } from "@/components/admin/AdminNotificationsClient";

export const metadata: Metadata = {
  title: "Broadcast & Alerts — Admin Ops",
};

export default async function AdminNotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ user?: string }>;
}) {
  await requireAdminPermission("notifications");
  const params = await searchParams;
  const { notifications, profiles, orders } = await getAdminOperationsData();

  return (
    <AdminNotificationsClient
      key={params.user ?? "default"}
      initialNotifications={notifications}
      profiles={profiles}
      orders={orders}
      initialRecipientId={params.user ?? ""}
    />
  );
}
