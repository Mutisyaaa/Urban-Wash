"use client";

import React, { useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Loader2,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatKsh } from "@/lib/pricing";
import { ServiceIcon } from "@/components/ServiceIcon";
import { AdminModalDialog } from "@/components/admin/AdminModalDialog";
import type { ServiceRow } from "@/lib/types/database";
import type { OrderWithItems } from "@/lib/types/orders";

const ICON_OPTIONS = [
  { key: "washing-machine", label: "Washing Machine" },
  { key: "shirt", label: "Dry Cleaning / Shirt" },
  { key: "bed", label: "Duvet / Bedding" },
  { key: "curtains", label: "Curtains / Drapes" },
  { key: "footprints", label: "Shoe Care" },
  { key: "sofa", label: "Couch / Sofa Cleaning" },
  { key: "sparkles", label: "Stain / Special Care" },
];

export function AdminServicesClient({
  initialServices,
  orders,
}: {
  initialServices: ServiceRow[];
  orders: OrderWithItems[];
}) {
  const router = useRouter();
  const createTitleId = useId();
  const deleteTitleId = useId();

  const [services, setServices] = useState<ServiceRow[]>(initialServices);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ServiceRow | null>(null);

  // Create form state
  const [newName, setNewName] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [newUnit, setNewUnit] = useState<
    "kg" | "item" | "set" | "pair" | "seat" | "flat"
  >("item");
  const [newPrice, setNewPrice] = useState("500");
  const [newBulkThreshold, setNewBulkThreshold] = useState("");
  const [newBulkPrice, setNewBulkPrice] = useState("");
  const [newPriceLabel, setNewPriceLabel] = useState("KSh 500");
  const [newSubtitle, setNewSubtitle] = useState("per item");
  const [newIconKey, setNewIconKey] = useState("sparkles");
  const [newDescription, setNewDescription] = useState("");

  const showSuccess = (msg: string) => {
    setErrorMsg(null);
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const serviceMetrics = useMemo(() => {
    const map = new Map<string, { revenue: number; units: number; orders: number }>();
    let totalUnits = 0;
    for (const order of orders) {
      if (order.status === "cancelled") continue;
      for (const item of order.order_items) {
        const key = String(item.service_id ?? item.service_name);
        const cur = map.get(key) ?? { revenue: 0, units: 0, orders: 0 };
        cur.revenue += Number(item.line_total);
        cur.units += Number(item.quantity);
        cur.orders += 1;
        totalUnits += Number(item.quantity);
        map.set(key, cur);
      }
    }

    const activeCount = services.filter((s) => s.is_active).length;
    let topName = "—";
    let topRev = -1;
    for (const svc of services) {
      const stats = map.get(String(svc.id)) ?? map.get(svc.name);
      if (stats && stats.revenue > topRev) {
        topRev = stats.revenue;
        topName = svc.name;
      }
    }

    return { map, activeCount, pausedCount: services.length - activeCount, totalUnits, topName };
  }, [services, orders]);

  const reloadServices = async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("services")
      .select("*")
      .order("sort_order", { ascending: true });
    if (data) setServices(data);
    router.refresh();
  };

  const patchLocalService = (id: number, patch: Partial<ServiceRow>) => {
    setServices((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...patch } : s))
    );
  };

  const handleSaveService = async (svc: ServiceRow) => {
    setBusyId(`save-${svc.id}`);
    setErrorMsg(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("services")
        .update({
          name: svc.name.trim(),
          description: svc.description.trim(),
          pricing_unit: svc.pricing_unit,
          unit_price: Number(svc.unit_price),
          bulk_threshold: svc.bulk_threshold ? Number(svc.bulk_threshold) : null,
          bulk_unit_price: svc.bulk_unit_price
            ? Number(svc.bulk_unit_price)
            : null,
          price_label: svc.price_label.trim(),
          subtitle: svc.subtitle.trim(),
          icon_key: svc.icon_key,
          sort_order: Number(svc.sort_order),
          is_active: svc.is_active,
        })
        .eq("id", svc.id);
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      await reloadServices();
      showSuccess(`Saved changes to ${svc.name}.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId("create");
    setErrorMsg(null);
    try {
      const supabase = createClient();
      const slug =
        newSlug.trim() ||
        newName
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-");
      const { error } = await supabase.from("services").insert({
        name: newName.trim(),
        slug,
        pricing_unit: newUnit,
        unit_price: Number(newPrice) || 0,
        bulk_threshold: newBulkThreshold ? Number(newBulkThreshold) : null,
        bulk_unit_price: newBulkPrice ? Number(newBulkPrice) : null,
        price_label: newPriceLabel.trim() || `KSh ${newPrice}`,
        subtitle: newSubtitle.trim() || "per item",
        description:
          newDescription.trim() || "Professional Urban Wash garment care service.",
        icon_key: newIconKey,
        is_active: true,
        sort_order: services.length + 1,
      });
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      setNewName("");
      setNewSlug("");
      setNewDescription("");
      setNewBulkThreshold("");
      setNewBulkPrice("");
      setCreateOpen(false);
      await reloadServices();
      showSuccess("New service added to catalog.");
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(`del-${deleteTarget.id}`);
    setErrorMsg(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("services")
        .delete()
        .eq("id", deleteTarget.id);
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      const deletedName = deleteTarget.name;
      setDeleteTarget(null);
      await reloadServices();
      showSuccess(`Deleted service "${deletedName}".`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          {toast}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800"
        >
          {errorMsg}
        </div>
      )}

      {/* Top Catalog Metrics + Add Button */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="grid flex-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Catalog Availability
            </p>
            <p className="mt-1.5 text-xl font-extrabold tabular-nums text-[#0B1F3A]">
              {serviceMetrics.activeCount} Active{" "}
              <span className="text-xs font-semibold text-slate-400">
                / {serviceMetrics.pausedCount} Paused
              </span>
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Total Units Ordered
            </p>
            <p className="mt-1.5 text-xl font-extrabold tabular-nums text-[#0B1F3A]">
              {serviceMetrics.totalUnits}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Top Revenue Service
            </p>
            <p className="mt-1.5 truncate text-xl font-extrabold text-[#1B75FF]">
              {serviceMetrics.topName}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1B75FF] px-5 py-3 text-xs font-bold text-white shadow-sm hover:bg-[#145FD6]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add New Service
        </button>
      </div>

      {/* Service Editor Matrix */}
      <div className="grid gap-5 xl:grid-cols-2">
        {services.map((svc) => {
          const stats = serviceMetrics.map.get(String(svc.id)) ??
            serviceMetrics.map.get(svc.name) ?? {
              revenue: 0,
              units: 0,
              orders: 0,
            };

          return (
            <article
              key={svc.id}
              className={`space-y-4 rounded-2xl border bg-white p-5 shadow-2xs ${
                svc.is_active ? "border-slate-200" : "border-slate-300 opacity-85"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1B75FF]">
                    <ServiceIcon iconKey={svc.icon_key} className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-[11px] font-mono text-slate-400">
                      /{svc.slug}
                    </p>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold tabular-nums text-emerald-700">
                        {formatKsh(stats.revenue)} earned
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        ({stats.orders} line items)
                      </span>
                    </div>
                  </div>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={svc.is_active}
                    onChange={(e) =>
                      patchLocalService(svc.id, { is_active: e.target.checked })
                    }
                    className="h-4 w-4 rounded"
                  />
                  {svc.is_active ? "Active" : "Paused"}
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">
                    Service Name
                  </label>
                  <input
                    type="text"
                    value={svc.name}
                    onChange={(e) =>
                      patchLocalService(svc.id, { name: e.target.value })
                    }
                    className="uw-input py-1.5 text-sm font-bold"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">
                    Price Label (Storefront)
                  </label>
                  <input
                    type="text"
                    value={svc.price_label}
                    onChange={(e) =>
                      patchLocalService(svc.id, { price_label: e.target.value })
                    }
                    className="uw-input py-1.5 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">
                    Base Price (KSh)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={svc.unit_price}
                    onChange={(e) =>
                      patchLocalService(svc.id, {
                        unit_price: Number(e.target.value),
                      })
                    }
                    className="uw-input py-1.5 text-sm font-bold tabular-nums"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">
                    Pricing Unit
                  </label>
                  <select
                    value={svc.pricing_unit}
                    onChange={(e) =>
                      patchLocalService(svc.id, { pricing_unit: e.target.value })
                    }
                    className="uw-input py-1.5 text-sm"
                  >
                    <option value="kg">kg</option>
                    <option value="item">item</option>
                    <option value="set">set</option>
                    <option value="pair">pair</option>
                    <option value="seat">seat</option>
                    <option value="flat">flat</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">
                    Bulk Threshold (Optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="e.g. 10"
                    value={svc.bulk_threshold ?? ""}
                    onChange={(e) =>
                      patchLocalService(svc.id, {
                        bulk_threshold: e.target.value
                          ? Number(e.target.value)
                          : null,
                      })
                    }
                    className="uw-input py-1.5 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">
                    Bulk Unit Price (KSh)
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="e.g. 180"
                    value={svc.bulk_unit_price ?? ""}
                    onChange={(e) =>
                      patchLocalService(svc.id, {
                        bulk_unit_price: e.target.value
                          ? Number(e.target.value)
                          : null,
                      })
                    }
                    className="uw-input py-1.5 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">
                    Subtitle
                  </label>
                  <input
                    type="text"
                    value={svc.subtitle}
                    onChange={(e) =>
                      patchLocalService(svc.id, { subtitle: e.target.value })
                    }
                    className="uw-input py-1.5 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-500">
                      Icon
                    </label>
                    <select
                      value={svc.icon_key}
                      onChange={(e) =>
                        patchLocalService(svc.id, { icon_key: e.target.value })
                      }
                      className="uw-input py-1.5 text-xs"
                    >
                      {ICON_OPTIONS.map((opt) => (
                        <option key={opt.key} value={opt.key}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-500">
                      Sort #
                    </label>
                    <input
                      type="number"
                      value={svc.sort_order}
                      onChange={(e) =>
                        patchLocalService(svc.id, {
                          sort_order: Number(e.target.value),
                        })
                      }
                      className="uw-input py-1.5 text-sm tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-500">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={svc.description}
                  onChange={(e) =>
                    patchLocalService(svc.id, { description: e.target.value })
                  }
                  className="uw-input py-1.5 text-xs"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(svc)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete
                </button>

                <button
                  type="button"
                  disabled={busyId === `save-${svc.id}`}
                  onClick={() => handleSaveService(svc)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B75FF] px-4 py-2 text-xs font-bold text-white shadow-2xs hover:bg-[#145FD6] disabled:opacity-60"
                >
                  {busyId === `save-${svc.id}` ? (
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Save Changes
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Add Service Modal */}
      <AdminModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        labelledBy={createTitleId}
        wide
      >
        <div className="divide-y divide-slate-200">
          <div className="flex items-center justify-between bg-gradient-to-r from-[#EFF6FF] via-[#F5F8FC] to-white px-6 py-4 text-[#0B1F3A]">
            <h2 id={createTitleId} className="text-lg font-extrabold">
              Add New Laundry Service
            </h2>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              aria-label="Close add service modal"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-[#0B1F3A]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleCreateService} className="grid gap-3.5 p-6 sm:grid-cols-2">
            <div>
              <label
                htmlFor="new-svc-name"
                className="mb-1 block text-xs font-bold text-slate-600"
              >
                Service Name
              </label>
              <input
                id="new-svc-name"
                type="text"
                required
                placeholder="e.g. Carpet Cleaning"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="uw-input py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="new-svc-slug"
                className="mb-1 block text-xs font-bold text-slate-600"
              >
                Slug (Auto if blank)
              </label>
              <input
                id="new-svc-slug"
                type="text"
                placeholder="carpet-cleaning"
                value={newSlug}
                onChange={(e) => setNewSlug(e.target.value)}
                className="uw-input py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="new-svc-price"
                className="mb-1 block text-xs font-bold text-slate-600"
              >
                Base Price (KSh)
              </label>
              <input
                id="new-svc-price"
                type="number"
                required
                min={0}
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                className="uw-input py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="new-svc-unit"
                className="mb-1 block text-xs font-bold text-slate-600"
              >
                Pricing Unit
              </label>
              <select
                id="new-svc-unit"
                value={newUnit}
                onChange={(e) =>
                  setNewUnit(
                    e.target.value as
                      | "kg"
                      | "item"
                      | "set"
                      | "pair"
                      | "seat"
                      | "flat"
                  )
                }
                className="uw-input py-2 text-sm"
              >
                <option value="item">item</option>
                <option value="kg">kg</option>
                <option value="set">set</option>
                <option value="pair">pair</option>
                <option value="seat">seat</option>
                <option value="flat">flat</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="new-svc-label"
                className="mb-1 block text-xs font-bold text-slate-600"
              >
                Price Label
              </label>
              <input
                id="new-svc-label"
                type="text"
                required
                value={newPriceLabel}
                onChange={(e) => setNewPriceLabel(e.target.value)}
                className="uw-input py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="new-svc-subtitle"
                className="mb-1 block text-xs font-bold text-slate-600"
              >
                Subtitle
              </label>
              <input
                id="new-svc-subtitle"
                type="text"
                required
                value={newSubtitle}
                onChange={(e) => setNewSubtitle(e.target.value)}
                className="uw-input py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="new-svc-bulk-thresh"
                className="mb-1 block text-xs font-bold text-slate-600"
              >
                Bulk Threshold (Optional)
              </label>
              <input
                id="new-svc-bulk-thresh"
                type="number"
                min={0}
                value={newBulkThreshold}
                onChange={(e) => setNewBulkThreshold(e.target.value)}
                className="uw-input py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="new-svc-bulk-price"
                className="mb-1 block text-xs font-bold text-slate-600"
              >
                Bulk Price KSh (Optional)
              </label>
              <input
                id="new-svc-bulk-price"
                type="number"
                min={0}
                value={newBulkPrice}
                onChange={(e) => setNewBulkPrice(e.target.value)}
                className="uw-input py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="new-svc-icon"
                className="mb-1 block text-xs font-bold text-slate-600"
              >
                Icon
              </label>
              <select
                id="new-svc-icon"
                value={newIconKey}
                onChange={(e) => setNewIconKey(e.target.value)}
                className="uw-input py-2 text-sm"
              >
                {ICON_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="new-svc-desc"
                className="mb-1 block text-xs font-bold text-slate-600"
              >
                Description
              </label>
              <textarea
                id="new-svc-desc"
                rows={2}
                placeholder="Deep extraction wash for Persian, wool, and synthetic carpets..."
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                className="uw-input py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2.5 sm:col-span-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === "create"}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B75FF] px-5 py-2 text-xs font-bold text-white hover:bg-[#145FD6]"
              >
                {busyId === "create" && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                )}
                Create Service
              </button>
            </div>
          </form>
        </div>
      </AdminModalDialog>

      {/* Delete Confirmation Modal (autoFocus on safe Cancel action) */}
      <AdminModalDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        labelledBy={deleteTitleId}
      >
        <div className="space-y-4 p-6">
          <h2 id={deleteTitleId} className="text-lg font-extrabold text-[#0B1F3A]">
            Delete &ldquo;{deleteTarget?.name}&rdquo;?
          </h2>
          <p className="text-sm text-slate-600">
            This removes the service from the catalog. Historical order items
            keep their snapshotted service name and price, or you can pause it
            instead by unchecking <strong>Active</strong>.
          </p>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              autoFocus
              onClick={() => setDeleteTarget(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busyId !== null}
              onClick={handleConfirmDelete}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
            >
              {busyId === `del-${deleteTarget?.id}` && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              )}
              Delete Service
            </button>
          </div>
        </div>
      </AdminModalDialog>
    </div>
  );
}
