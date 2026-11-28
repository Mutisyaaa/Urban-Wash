import type { Metadata } from "next";
import {
  getAdminOperationsData,
  requireAdminPermission,
} from "@/lib/admin/queries";
import { AdminOrdersClient } from "@/components/admin/AdminOrdersClient";

export const metadata: Metadata = {
  title: "Dispatch & Orders — Admin Ops",
};

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    status?: string;
    rider?: string;
    new?: string;
  }>;
}) {
  await requireAdminPermission("orders");
  const params = await searchParams;
  const { orders, services, profiles } = await getAdminOperationsData();

  const q = params.q ?? "";
  const status = params.status ?? "all";
  const rider = params.rider ?? "all";
  const openCreate = params.new === "1";

  return (
    <AdminOrdersClient
      key={`${q}|${status}|${rider}|${openCreate}`}
      initialOrders={orders}
      services={services}
      profiles={profiles}
      initialQuery={q}
      initialStatus={status}
      initialRider={rider}
      initialOpenCreate={openCreate}
    />
  );
}
