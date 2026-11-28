import type { Metadata } from "next";
import {
  getAdminOperationsData,
  requireAdminPermission,
} from "@/lib/admin/queries";
import { AdminUsersClient } from "@/components/admin/AdminUsersClient";

export const metadata: Metadata = {
  title: "Riders & Customers — Admin Ops",
};

export default async function AdminUsersPage() {
  const { profile } = await requireAdminPermission("users");
  const { profiles, orders } = await getAdminOperationsData();

  return (
    <AdminUsersClient
      initialProfiles={profiles}
      orders={orders}
      currentAdminId={profile.id}
      isMainAdmin={Boolean(profile.is_main_admin)}
    />
  );
}
