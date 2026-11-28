"use client";

import React, { useCallback, useEffect, useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  Download,
  Eye,
  Kanban,
  Loader2,
  Plus,
  Search,
  Table2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { broadcastOrderUpdate } from "@/lib/realtime/orderTracking";
import {
  buildOrdersCsv,
  NEXT_ORDER_STAGE,
} from "@/lib/admin/constants";
import {
  formatKsh,
  formatOrderDate,
  formatOrderTimestamp,
  ORDER_STAGES,
  ORDER_STATUS_META,
  type OrderStatus,
} from "@/lib/pricing";
import { AdminOrderInspectorDialog } from "@/components/admin/AdminOrderInspectorDialog";
import { AdminCreateOrderDialog } from "@/components/admin/AdminCreateOrderDialog";
import type { ProfileRow, ServiceRow } from "@/lib/types/database";
import type { OrderWithItems } from "@/lib/types/orders";

type SortColumn = "order_code" | "pickup_date" | "total_amount" | "status";
type SortDirection = "ascending" | "descending";

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

function SortHeaderButton({
  label,
  active,
  direction,
  onClick,
}: {
  label: string;
  active: boolean;
  direction: SortDirection;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} className="uw-sort-btn">
      <span>{label}</span>
      {active ? (
        direction === "ascending" ? (
          <ArrowUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <ArrowDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )
      ) : (
        <ArrowUpDown
          className="h-3.5 w-3.5 shrink-0 opacity-45"
          aria-hidden="true"
        />
      )}
    </button>
  );
}

export function AdminOrdersClient({
  initialOrders,
  services,
  profiles,
  initialQuery = "",
  initialStatus = "all",
  initialRider = "all",
  initialOpenCreate = false,
}: {
  initialOrders: OrderWithItems[];
  services: ServiceRow[];
  profiles: ProfileRow[];
  initialQuery?: string;
  initialStatus?: string;
  initialRider?: string;
  initialOpenCreate?: boolean;
}) {
  const router = useRouter();
  const captionId = useId();
  const [orders, setOrders] = useState<OrderWithItems[]>(initialOrders);
  const [viewMode, setViewMode] = useState<"board" | "table">("board");
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [riderFilter, setRiderFilter] = useState(initialRider);
  const [hideDemo, setHideDemo] = useState(false);

  const [sortCol, setSortCol] = useState<SortColumn>("order_code");
  const [sortDir, setSortDir] = useState<SortDirection>("descending");
  const [sortAnnouncement, setSortAnnouncement] = useState("");

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkStatus, setBulkStatus] = useState<OrderStatus>("in_cleaning");
  const [bulkRider, setBulkRider] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [inspectOrderId, setInspectOrderId] = useState<number | null>(null);
  const [createOpen, setCreateOpen] = useState(initialOpenCreate);
  const [showCancelled, setShowCancelled] = useState(false);

  const riders = useMemo(
    () => profiles.filter((p) => p.role === "rider" || p.role === "admin"),
    [profiles]
  );

  const profilesById = useMemo(
    () => Object.fromEntries(profiles.map((p) => [p.id, p])),
    [profiles]
  );

  const inspectedOrder = useMemo(
    () => orders.find((o) => o.id === inspectOrderId) ?? null,
    [orders, inspectOrderId]
  );

  const showSuccess = (msg: string) => {
    setErrorMsg(null);
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const reloadOrders = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("orders")
      .select("*, order_items(*)")
      .order("created_at", { ascending: false });
    if (data) {
      setOrders(data as unknown as OrderWithItems[]);
    }
    router.refresh();
  }, [router]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("admin-orders-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        () => {
          reloadOrders();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [reloadOrders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (hideDemo && o.is_demo) return false;
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (paymentFilter !== "all" && o.payment_status !== paymentFilter)
        return false;
      if (riderFilter === "unassigned" && o.rider_id !== null) return false;
      if (
        riderFilter !== "all" &&
        riderFilter !== "unassigned" &&
        o.rider_id !== riderFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        o.order_code.toLowerCase().includes(q) ||
        o.customer_name.toLowerCase().includes(q) ||
        o.customer_phone.toLowerCase().includes(q) ||
        o.pickup_address.toLowerCase().includes(q)
      );
    });
  }, [orders, hideDemo, statusFilter, paymentFilter, riderFilter, searchQuery]);

  const sortedOrders = useMemo(() => {
    const factor = sortDir === "ascending" ? 1 : -1;
    return [...filteredOrders].sort((a, b) => {
      switch (sortCol) {
        case "total_amount":
          return factor * (Number(a.total_amount) - Number(b.total_amount));
        case "pickup_date": {
          const tA = Date.parse(a.pickup_date) || 0;
          const tB = Date.parse(b.pickup_date) || 0;
          return factor * (tA - tB);
        }
        case "status":
          return factor * collator.compare(a.status, b.status);
        case "order_code":
        default:
          return factor * collator.compare(a.order_code, b.order_code);
      }
    });
  }, [filteredOrders, sortCol, sortDir]);

  const handleSort = (col: SortColumn, colLabel: string) => {
    const nextDir: SortDirection =
      sortCol === col && sortDir === "ascending" ? "descending" : "ascending";
    setSortCol(col);
    setSortDir(nextDir);
    setSortAnnouncement(
      `Sorted by ${colLabel}, ${nextDir}, ${filteredOrders.length} orders`
    );
  };

  const updateOrderField = async (
    orderId: number,
    patch: { status?: OrderStatus; rider_id?: string | null; payment_status?: string },
    successText: string,
    key: string
  ) => {
    setBusyKey(key);
    setErrorMsg(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("orders")
        .update(patch)
        .eq("id", orderId);
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      if (patch.status) {
        const target = orders.find((o) => o.id === orderId);
        if (target) void broadcastOrderUpdate(target.order_code, patch.status);
      }
      await reloadOrders();
      showSuccess(successText);
    } finally {
      setBusyKey(null);
    }
  };

  const applyBulkUpdate = async (
    patch: { status?: OrderStatus; rider_id?: string | null; payment_status?: string },
    label: string
  ) => {
    if (selectedIds.length === 0) return;
    setBusyKey("bulk");
    setErrorMsg(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("orders")
        .update(patch)
        .in("id", selectedIds);
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      if (patch.status) {
        for (const id of selectedIds) {
          const target = orders.find((o) => o.id === id);
          if (target) void broadcastOrderUpdate(target.order_code, patch.status);
        }
      }
      const count = selectedIds.length;
      setSelectedIds([]);
      await reloadOrders();
      showSuccess(`${label} applied to ${count} order(s).`);
    } finally {
      setBusyKey(null);
    }
  };

  const handleExportCsv = () => {
    const csv = buildOrdersCsv(sortedOrders, profilesById);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `urban-wash-orders-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const cancelledOrders = filteredOrders.filter((o) => o.status === "cancelled");
  const allFilteredSelected =
    sortedOrders.length > 0 &&
    sortedOrders.every((o) => selectedIds.includes(o.id));

  return (
    <div className="space-y-5">
      <div role="status" className="visually-hidden">
        {sortAnnouncement}
      </div>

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

      {/* Operations Toolbar */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="relative min-w-56 flex-1 max-w-sm">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search orders"
                placeholder="Order code, customer, phone, area..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="uw-input py-2 pl-9 text-xs"
              />
            </div>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="uw-input w-auto py-2 text-xs font-semibold"
            >
              <option value="all">All Statuses</option>
              {(Object.keys(ORDER_STATUS_META) as OrderStatus[]).map((st) => (
                <option key={st} value={st}>
                  {ORDER_STATUS_META[st].label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by payment status"
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="uw-input w-auto py-2 text-xs font-semibold"
            >
              <option value="all">All Payments</option>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
              <option value="refunded">Refunded</option>
            </select>

            <select
              aria-label="Filter by assigned rider"
              value={riderFilter}
              onChange={(e) => setRiderFilter(e.target.value)}
              className="uw-input w-auto py-2 text-xs font-semibold"
            >
              <option value="all">All Riders</option>
              <option value="unassigned">Unassigned Only</option>
              {riders.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.full_name || r.email}
                </option>
              ))}
            </select>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={hideDemo}
                onChange={(e) => setHideDemo(e.target.checked)}
                className="h-3.5 w-3.5 rounded"
              />
              Hide Demo
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                aria-pressed={viewMode === "board"}
                onClick={() => setViewMode("board")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  viewMode === "board"
                    ? "bg-[#1B75FF] text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Kanban className="h-3.5 w-3.5" aria-hidden="true" />
                Dispatch Board
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "table"}
                onClick={() => setViewMode("table")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  viewMode === "table"
                    ? "bg-[#1B75FF] text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                Operations Table
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </button>

            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B75FF] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#145FD6]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Walk-in Order
            </button>
          </div>
        </div>

        {/* Bulk Action Bar (in Table View when rows checked) */}
        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-xs">
            <span className="font-extrabold text-[#0B1F3A] tabular-nums">
              {selectedIds.length} order(s) selected
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Bulk target status"
                value={bulkStatus}
                onChange={(e) => setBulkStatus(e.target.value as OrderStatus)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold"
              >
                {(Object.keys(ORDER_STATUS_META) as OrderStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {ORDER_STATUS_META[st].label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busyKey === "bulk"}
                onClick={() =>
                  applyBulkUpdate({ status: bulkStatus }, "Bulk status update")
                }
                className="rounded-lg bg-[#1B75FF] px-3 py-1.5 font-bold text-white hover:bg-[#145FD6]"
              >
                Set Status
              </button>

              <select
                aria-label="Bulk assign rider"
                value={bulkRider}
                onChange={(e) => setBulkRider(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold"
              >
                <option value="">Unassign Rider</option>
                {riders.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.full_name || r.email}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busyKey === "bulk"}
                onClick={() =>
                  applyBulkUpdate(
                    { rider_id: bulkRider || null },
                    "Bulk rider assignment"
                  )
                }
                className="rounded-lg bg-[#1B75FF] px-3 py-1.5 font-bold text-white hover:bg-[#145FD6]"
              >
                Assign
              </button>

              <button
                type="button"
                disabled={busyKey === "bulk"}
                onClick={() =>
                  applyBulkUpdate({ payment_status: "paid" }, "Bulk mark paid")
                }
                className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700"
              >
                Mark Paid
              </button>

              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold text-slate-600"
              >
                Clear
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Kanban Dispatch Board View */}
      {viewMode === "board" && (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            {ORDER_STAGES.map((stage) => {
              const stageOrders = sortedOrders.filter(
                (o) => o.status === stage.key
              );
              const stageSum = stageOrders.reduce(
                (acc, o) => acc + Number(o.total_amount),
                0
              );
              return (
                <section
                  key={stage.key}
                  aria-label={`${stage.label} column`}
                  className="flex flex-col rounded-2xl border border-slate-200 bg-slate-100/70 p-3"
                >
                  <div className="mb-3 flex items-center justify-between px-1">
                    <div>
                      <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F3A]">
                        {stage.label}
                      </h2>
                      <p className="text-[11px] font-semibold tabular-nums text-slate-500">
                        {formatKsh(stageSum)}
                      </p>
                    </div>
                    <span className="rounded-lg bg-white px-2 py-0.5 text-xs font-extrabold tabular-nums text-[#0B1F3A] shadow-2xs">
                      {stageOrders.length}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {stageOrders.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300 bg-white/60 p-4 text-center text-[11px] font-medium text-slate-400">
                        Empty stage
                      </div>
                    ) : (
                      stageOrders.map((order) => {
                        const next =
                          NEXT_ORDER_STAGE[order.status as OrderStatus];
                        return (
                          <article
                            key={order.id}
                            className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="text-sm font-extrabold tabular-nums text-[#0B1F3A]">
                                    {order.order_code}
                                  </span>
                                  {order.is_demo && (
                                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-500">
                                      Demo
                                    </span>
                                  )}
                                  {order.customer_confirmed_at && (
                                    <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-800">
                                      Confirmed
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs font-bold text-slate-700">
                                  {order.customer_name}
                                </p>
                              </div>
                              <div className="text-right">
                                <p className="text-xs font-extrabold tabular-nums text-[#0B1F3A]">
                                  {formatKsh(order.total_amount)}
                                </p>
                                <span
                                  className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                    order.payment_status === "paid"
                                      ? "bg-emerald-100 text-emerald-800"
                                      : "bg-amber-100 text-amber-800"
                                  }`}
                                >
                                  {order.payment_status}
                                </span>
                              </div>
                            </div>

                            <div className="text-[11px] text-slate-500">
                              <p className="truncate font-medium">
                                {order.pickup_address}
                              </p>
                              <p className="tabular-nums">
                                {formatOrderDate(order.pickup_date)} •{" "}
                                {order.pickup_time_slot}
                              </p>
                            </div>

                            <select
                              aria-label={`Rider for ${order.order_code}`}
                              disabled={busyKey === `rider-${order.id}`}
                              value={order.rider_id ?? ""}
                              onChange={(e) =>
                                updateOrderField(
                                  order.id,
                                  { rider_id: e.target.value || null },
                                  "Rider assignment updated.",
                                  `rider-${order.id}`
                                )
                              }
                              className={`w-full rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                                !order.rider_id && order.status !== "delivered"
                                  ? "border-amber-300 bg-amber-50 text-amber-900"
                                  : "border-slate-200 bg-slate-50 text-slate-700"
                              }`}
                            >
                              <option value="">Unassigned Rider</option>
                              {riders.map((r) => (
                                <option key={r.id} value={r.id}>
                                  {r.full_name || r.email}
                                </option>
                              ))}
                            </select>

                            <div className="flex items-center gap-1.5 pt-0.5">
                              {next && (
                                <button
                                  type="button"
                                  disabled={busyKey === `adv-${order.id}`}
                                  onClick={() =>
                                    updateOrderField(
                                      order.id,
                                      { status: next.next },
                                      `${order.order_code} moved to ${
                                        ORDER_STATUS_META[next.next].label
                                      }.`,
                                      `adv-${order.id}`
                                    )
                                  }
                                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#1B75FF] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#145FD6] disabled:opacity-60"
                                >
                                  {busyKey === `adv-${order.id}` ? (
                                    <Loader2
                                      className="h-3 w-3 animate-spin"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <>
                                      Advance
                                      <ArrowRight
                                        className="h-3 w-3"
                                        aria-hidden="true"
                                      />
                                    </>
                                  )}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setInspectOrderId(order.id)}
                                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#0B1F3A] hover:bg-slate-50"
                              >
                                <Eye className="h-3 w-3" aria-hidden="true" />
                                Inspect
                              </button>
                            </div>
                          </article>
                        );
                      })
                    )}
                  </div>
                </section>
              );
            })}
          </div>

          {cancelledOrders.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <button
                type="button"
                onClick={() => setShowCancelled((v) => !v)}
                className="flex w-full items-center justify-between text-xs font-bold text-rose-800"
              >
                <span>
                  Cancelled Orders ({cancelledOrders.length})
                </span>
                <span>{showCancelled ? "Hide" : "Show"}</span>
              </button>
              {showCancelled && (
                <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {cancelledOrders.map((order) => (
                    <div
                      key={order.id}
                      className="flex items-center justify-between rounded-xl border border-rose-100 bg-rose-50/40 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-bold text-[#0B1F3A] tabular-nums">
                          {order.order_code}
                        </span>{" "}
                        — {order.customer_name}
                      </div>
                      <button
                        type="button"
                        onClick={() => setInspectOrderId(order.id)}
                        className="font-bold text-[#1B75FF] hover:underline"
                      >
                        Inspect
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Sortable Operations Table View */}
      {viewMode === "table" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
          <div
            tabIndex={0}
            role="region"
            aria-labelledby={captionId}
            className="table-wrapper"
          >
            <table
              className="uw-table"
              style={
                {
                  "--label-2": '"Customer"',
                  "--label-3": '"Pickup"',
                  "--label-4": '"Amount"',
                  "--label-5": '"Status"',
                  "--label-6": '"Rider"',
                  "--label-7": '"Inspect"',
                } as React.CSSProperties
              }
            >
              <caption id={captionId} className="visually-hidden">
                Urban Wash operations orders directory
              </caption>
              <thead>
                <tr>
                  <th
                    scope="col"
                    aria-sort={sortCol === "order_code" ? sortDir : undefined}
                  >
                    <div className="flex items-center">
                      <input
                        type="checkbox"
                        aria-label="Select all visible orders"
                        checked={allFilteredSelected}
                        onChange={(e) =>
                          setSelectedIds(
                            e.target.checked
                              ? sortedOrders.map((o) => o.id)
                              : []
                          )
                        }
                        className="ml-3 h-4 w-4 rounded"
                      />
                      <SortHeaderButton
                        label="Order #"
                        active={sortCol === "order_code"}
                        direction={sortDir}
                        onClick={() => handleSort("order_code", "Order number")}
                      />
                    </div>
                  </th>
                  <th scope="col">Customer</th>
                  <th
                    scope="col"
                    aria-sort={sortCol === "pickup_date" ? sortDir : undefined}
                  >
                    <SortHeaderButton
                      label="Pickup"
                      active={sortCol === "pickup_date"}
                      direction={sortDir}
                      onClick={() => handleSort("pickup_date", "Pickup date")}
                    />
                  </th>
                  <th
                    scope="col"
                    aria-sort={sortCol === "total_amount" ? sortDir : undefined}
                  >
                    <SortHeaderButton
                      label="Amount"
                      active={sortCol === "total_amount"}
                      direction={sortDir}
                      onClick={() => handleSort("total_amount", "Amount")}
                    />
                  </th>
                  <th
                    scope="col"
                    aria-sort={sortCol === "status" ? sortDir : undefined}
                  >
                    <SortHeaderButton
                      label="Status"
                      active={sortCol === "status"}
                      direction={sortDir}
                      onClick={() => handleSort("status", "Status")}
                    />
                  </th>
                  <th scope="col">Rider</th>
                  <th scope="col">Inspect</th>
                </tr>
              </thead>
              <tbody>
                {sortedOrders.map((order) => {
                  const checked = selectedIds.includes(order.id);
                  return (
                    <tr key={order.id}>
                      <th scope="row">
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            aria-label={`Select order ${order.order_code}`}
                            checked={checked}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked
                                  ? [...prev, order.id]
                                  : prev.filter((id) => id !== order.id)
                              )
                            }
                            className="h-4 w-4 rounded"
                          />
                          <div>
                            <div className="tabular-nums">
                              {order.order_code}
                            </div>
                            <div className="text-[11px] font-medium tabular-nums text-slate-400">
                              {formatOrderTimestamp(order.placed_at)}
                            </div>
                          </div>
                        </div>
                      </th>
                      <td>
                        <div className="font-semibold text-slate-800">
                          {order.customer_name}
                        </div>
                        <div className="text-xs tabular-nums text-slate-500">
                          {order.customer_phone}
                        </div>
                      </td>
                      <td>
                        <div className="tabular-nums">
                          {formatOrderDate(order.pickup_date)}
                        </div>
                        <div className="max-w-44 truncate text-xs text-slate-500">
                          {order.pickup_address}
                        </div>
                      </td>
                      <td>
                        <div className="font-extrabold tabular-nums text-[#0B1F3A]">
                          {formatKsh(order.total_amount)}
                        </div>
                        <button
                          type="button"
                          disabled={busyKey === `pay-${order.id}`}
                          onClick={() =>
                            updateOrderField(
                              order.id,
                              {
                                payment_status:
                                  order.payment_status === "paid"
                                    ? "pending"
                                    : "paid",
                              },
                              `Payment marked ${
                                order.payment_status === "paid"
                                  ? "pending"
                                  : "paid"
                              }.`,
                              `pay-${order.id}`
                            )
                          }
                          className={`mt-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            order.payment_status === "paid"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {order.payment_status}
                        </button>
                      </td>
                      <td>
                        <select
                          aria-label={`Status for ${order.order_code}`}
                          disabled={busyKey === `st-${order.id}`}
                          value={order.status}
                          onChange={(e) =>
                            updateOrderField(
                              order.id,
                              { status: e.target.value as OrderStatus },
                              `Order ${order.order_code} status updated.`,
                              `st-${order.id}`
                            )
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-[#0B1F3A]"
                        >
                          {(
                            Object.keys(ORDER_STATUS_META) as OrderStatus[]
                          ).map((st) => (
                            <option key={st} value={st}>
                              {ORDER_STATUS_META[st].label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          aria-label={`Assign rider for ${order.order_code}`}
                          disabled={busyKey === `rider-${order.id}`}
                          value={order.rider_id ?? ""}
                          onChange={(e) =>
                            updateOrderField(
                              order.id,
                              { rider_id: e.target.value || null },
                              "Rider updated.",
                              `rider-${order.id}`
                            )
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                        >
                          <option value="">Unassigned</option>
                          {riders.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.full_name || r.email}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={() => setInspectOrderId(order.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-[#1B75FF] hover:bg-blue-50"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          Inspect
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <AdminOrderInspectorDialog
        order={inspectedOrder}
        riders={riders}
        onClose={() => setInspectOrderId(null)}
        onUpdated={async (msg) => {
          await reloadOrders();
          if (msg) showSuccess(msg);
        }}
      />

      <AdminCreateOrderDialog
        open={createOpen}
        services={services}
        profiles={profiles}
        riders={riders}
        onClose={() => setCreateOpen(false)}
        onCreated={async (orderCode) => {
          await reloadOrders();
          showSuccess(`Walk-in order ${orderCode} created.`);
        }}
      />
    </div>
  );
}
