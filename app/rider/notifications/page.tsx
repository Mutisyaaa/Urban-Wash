import type { Metadata } from "next";
import { getRiderOperationsData, requireRiderContext } from "@/lib/rider/queries";
import { NotificationsFeed } from "@/components/NotificationsFeed";

export const metadata: Metadata = {
  title: "Rider Dispatch Alerts",
};

export default async function RiderNotificationsPage() {
  const { profile } = await requireRiderContext();
  const { notifications } = await getRiderOperationsData(profile.id);

  return (
    <NotificationsFeed
      userId={profile.id}
      initialNotifications={notifications}
    />
  );
}
