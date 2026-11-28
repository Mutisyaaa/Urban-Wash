import type { Metadata } from "next";
import { getRiderOperationsData, requireRiderContext } from "@/lib/rider/queries";
import { RiderDashboardClient } from "@/components/rider/RiderDashboardClient";

export const metadata: Metadata = {
  title: "Rider Dispatch Portal",
};

export default async function RiderDashboardPage() {
  const { profile } = await requireRiderContext();
  const { orders } = await getRiderOperationsData(profile.id);

  return <RiderDashboardClient riderId={profile.id} initialOrders={orders} />;
}
