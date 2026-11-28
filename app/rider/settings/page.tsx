import type { Metadata } from "next";
import { requireRiderContext } from "@/lib/rider/queries";
import { AdminSecurityForm } from "@/components/admin/AdminSecurityForm";

export const metadata: Metadata = {
  title: "Rider Account & Security",
};

export default async function RiderSettingsPage() {
  const { profile } = await requireRiderContext();

  return (
    <AdminSecurityForm
      profile={profile}
      roleLabel="Rider"
      titleLabel="Rider"
    />
  );
}
