import type { Metadata } from "next";
import { getRiderOperationsData, requireRiderContext } from "@/lib/rider/queries";
import { RiderHistoryClient } from "@/components/rider/RiderHistoryClient";

export const metadata: Metadata = {
  title: "Rider Run History",
};

export default async function RiderHistoryPage() {
  const { profile } = await requireRiderContext();
  const { orders } = await getRiderOperationsData(profile.id);

  return <RiderHistoryClient orders={orders} />;
}
