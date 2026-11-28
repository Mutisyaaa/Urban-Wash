import type { Metadata } from "next";
import { requireAdminContext } from "@/lib/admin/queries";
import { AdminSecurityForm } from "@/components/admin/AdminSecurityForm";

export const metadata: Metadata = {
  title: "Admin Account & Security",
};

export default async function AdminSettingsPage() {
  const { profile } = await requireAdminContext();

  return <AdminSecurityForm profile={profile} />;
}
