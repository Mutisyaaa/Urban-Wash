import type { Metadata } from "next";
import {
  getAdminOperationsData,
  requireAdminPermission,
} from "@/lib/admin/queries";
import { AdminServicesClient } from "@/components/admin/AdminServicesClient";

export const metadata: Metadata = {
  title: "Services & Pricing — Admin Ops",
};

export default async function AdminServicesPage() {
  await requireAdminPermission("services");
  const { services, orders } = await getAdminOperationsData();

  return <AdminServicesClient initialServices={services} orders={orders} />;
}
