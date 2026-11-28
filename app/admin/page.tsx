import type { Metadata } from "next";
import {
  getAdminOperationsData,
  requireAdminPermission,
} from "@/lib/admin/queries";
import { AdminOverviewClient } from "@/components/admin/AdminOverviewClient";

export const metadata: Metadata = {
  title: "Admin Operations Overview",
};

export default async function AdminOverviewPage() {
  await requireAdminPermission("overview");
  const { orders, services, profiles, notifications } =
    await getAdminOperationsData();

  return (
    <AdminOverviewClient
      initialOrders={orders}
      initialServices={services}
      initialProfiles={profiles}
      initialNotifications={notifications}
    />
  );
}
