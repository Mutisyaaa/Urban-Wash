"use client";

import React, { useId, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bell,
  CheckCircle2,
  Crown,
  Lock,
  Phone,
  Search,
  ShieldCheck,
  Truck,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  ACTIVE_ORDER_STATUSES,
  ADMIN_PERMISSION_META,
  ALL_ADMIN_PERMISSIONS,
  type AdminPermission,
} from "@/lib/admin/constants";
import { formatKsh, formatOrderDate, type OrderStatus } from "@/lib/pricing";
import type { ProfileRow } from "@/lib/types/database";
import type { OrderWithItems } from "@/lib/types/orders";

type UserSortCol = "name" | "orders_count" | "spend" | "joined";
type SortDir = "ascending" | "descending";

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
  direction: SortDir;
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

export function AdminUsersClient({
  initialProfiles,
  orders,
  currentAdminId,
  isMainAdmin,
}: {
  initialProfiles: ProfileRow[];
  orders: OrderWithItems[];
  currentAdminId: string;
  isMainAdmin: boolean;
}) {
  const router = useRouter();
  const captionId = useId();
  const [profiles, setProfiles] = useState<ProfileRow[]>(initialProfiles);
  const [roleFilter, setRoleFilter] = useState<"all" | "customer" | "rider" | "admin">(
    "all"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [sortCol, setSortCol] = useState<UserSortCol>("joined");
  const [sortDir, setSortDir] = useState<SortDir>("descending");
  const [sortAnnouncement, setSortAnnouncement] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const showSuccess = (msg: string) => {
    setErrorMsg(null);
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const userOrderStats = useMemo(() => {
    const map = new Map<
      string,
      {
        customerOrders: number;
        spend: number;
        assignedActive: number;
        assignedDone: number;
      }
    >();

    for (const p of profiles) {
      map.set(p.id, {
        customerOrders: 0,
        spend: 0,
        assignedActive: 0,
        assignedDone: 0,
      });
    }

    for (const order of orders) {
      if (order.user_id) {
        const entry = map.get(order.user_id);
        if (entry) {
          entry.customerOrders += 1;
          if (order.status !== "cancelled") {
            entry.spend += Number(order.total_amount);
          }
        }
      }
      if (order.rider_id) {
        const rEntry = map.get(order.rider_id);
        if (rEntry) {
          if (ACTIVE_ORDER_STATUSES.includes(order.status as OrderStatus)) {
            rEntry.assignedActive += 1;
          } else if (order.status === "delivered") {
            rEntry.assignedDone += 1;
          }
        }
      }
    }

    return map;
  }, [profiles, orders]);

  const roleCounts = useMemo(() => {
    return {
      total: profiles.length,
      customers: profiles.filter((p) => p.role === "customer").length,
      riders: profiles.filter((p) => p.role === "rider").length,
      admins: profiles.filter((p) => p.role === "admin").length,
    };
  }, [profiles]);

  const fleetRoster = useMemo(
    () => profiles.filter((p) => p.role === "rider" || p.role === "admin"),
    [profiles]
  );

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profiles.filter((p) => {
      if (roleFilter !== "all" && p.role !== roleFilter) return false;
      if (!q) return true;
      return (
        p.full_name.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        (p.phone ?? "").toLowerCase().includes(q) ||
        (p.default_address ?? "").toLowerCase().includes(q)
      );
    });
  }, [profiles, roleFilter, searchQuery]);

  const sortedProfiles = useMemo(() => {
    const factor = sortDir === "ascending" ? 1 : -1;
    return [...filteredProfiles].sort((a, b) => {
      const sA = userOrderStats.get(a.id);
      const sB = userOrderStats.get(b.id);
      switch (sortCol) {
        case "name":
          return (
            factor *
            collator.compare(a.full_name || a.email, b.full_name || b.email)
          );
        case "orders_count":
          return factor * ((sA?.customerOrders ?? 0) - (sB?.customerOrders ?? 0));
        case "spend":
          return factor * ((sA?.spend ?? 0) - (sB?.spend ?? 0));
        case "joined":
        default: {
          const tA = Date.parse(a.created_at) || 0;
          const tB = Date.parse(b.created_at) || 0;
          return factor * (tA - tB);
        }
      }
    });
  }, [filteredProfiles, sortCol, sortDir, userOrderStats]);

  const handleSort = (col: UserSortCol, label: string) => {
    const nextDir: SortDir =
      sortCol === col && sortDir === "ascending" ? "descending" : "ascending";
    setSortCol(col);
    setSortDir(nextDir);
    setSortAnnouncement(
      `Sorted by ${label}, ${nextDir}, ${filteredProfiles.length} users`
    );
  };

  const handleRoleChange = async (profileId: string, nextRole: string) => {
    if (profileId === currentAdminId) {
      setErrorMsg("You cannot change your own active Admin role.");
      return;
    }
    setBusyId(profileId);
    setErrorMsg(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("profiles")
        .update({ role: nextRole })
        .eq("id", profileId);
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      setProfiles((prev) =>
        prev.map((p) => (p.id === profileId ? { ...p, role: nextRole } : p))
      );
      router.refresh();
      showSuccess(`Updated user role to ${nextRole}.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePermission = async (
    target: ProfileRow,
    permission: AdminPermission
  ) => {
    if (!isMainAdmin || target.is_main_admin) return;
    const current = Array.isArray(target.admin_permissions)
      ? target.admin_permissions
      : [];
    const hasPerm = current.includes(permission);
    const nextPermissions = hasPerm
      ? current.filter((p) => p !== permission)
      : [...current, permission];

    setBusyId(`perm-${target.id}-${permission}`);
    setErrorMsg(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("profiles")
        .update({ admin_permissions: nextPermissions })
        .eq("id", target.id);
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === target.id ? { ...p, admin_permissions: nextPermissions } : p
        )
      );
      router.refresh();
      showSuccess(
        `${hasPerm ? "Revoked" : "Granted"} ${
          ADMIN_PERMISSION_META[permission].label
        } access for ${target.full_name || target.email}.`
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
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

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-slate-500">
            <span>Total Accounts</span>
            <Users className="h-4 w-4 text-[#1B75FF]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-[#0B1F3A]">
            {roleCounts.total}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-slate-500">
            <span>Customers</span>
            <Users className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-[#0B1F3A]">
            {roleCounts.customers}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-slate-500">
            <span>Active Riders</span>
            <Truck className="h-4 w-4 text-sky-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-[#0B1F3A]">
            {roleCounts.riders}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-slate-500">
            <span>Ops Admins</span>
            <ShieldCheck className="h-4 w-4 text-amber-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-[#0B1F3A]">
            {roleCounts.admins}
          </p>
        </div>
      </div>

      {/* Rider & Dispatch Fleet Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-[#0B1F3A]">
              Dispatch Fleet Workload
            </h2>
            <p className="text-xs text-slate-500">
              Riders and admins eligible for pickup &amp; delivery assignments.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {fleetRoster.map((member) => {
            const stats = userOrderStats.get(member.id);
            return (
              <div
                key={member.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold text-[#0B1F3A]">
                      {member.full_name || member.email}
                    </p>
                    {member.phone ? (
                      <a
                        href={`tel:${member.phone}`}
                        className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold tabular-nums text-[#1B75FF] hover:underline"
                      >
                        <Phone className="h-3 w-3" aria-hidden="true" />
                        {member.phone}
                      </a>
                    ) : (
                      <p className="mt-0.5 text-xs text-slate-400">
                        No phone saved
                      </p>
                    )}
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                      member.role === "admin"
                        ? "bg-amber-100 text-amber-900"
                        : "bg-sky-100 text-sky-800"
                    }`}
                  >
                    {member.role}
                  </span>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                  <div className="flex gap-4 tabular-nums">
                    <span>
                      <strong className="text-[#1B75FF]">
                        {stats?.assignedActive ?? 0}
                      </strong>{" "}
                      active
                    </span>
                    <span className="text-slate-500">
                      <strong>{stats?.assignedDone ?? 0}</strong> delivered
                    </span>
                  </div>
                  <Link
                    href={`/admin/orders?rider=${member.id}`}
                    className="font-bold text-[#0B1F3A] hover:text-[#1B75FF]"
                  >
                    View Runs →
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Sortable Directory Table */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1">
            {(["all", "customer", "rider", "admin"] as const).map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={roleFilter === r}
                onClick={() => setRoleFilter(r)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold capitalize transition ${
                  roleFilter === r
                    ? "bg-[#1B75FF] text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {r === "all" ? "All Users" : `${r}s`}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search users"
              placeholder="Search name, email, phone..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="uw-input py-2 pl-9 text-xs"
            />
          </div>
        </div>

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
                "--label-2": '"Contact"',
                "--label-3": '"Orders"',
                "--label-4": '"Lifetime Spend"',
                "--label-5": '"Joined"',
                "--label-6": '"Role"',
                "--label-7": '"Action"',
              } as React.CSSProperties
            }
          >
            <caption id={captionId} className="visually-hidden">
              Urban Wash customers, riders, and admins directory
            </caption>
            <thead>
              <tr>
                <th
                  scope="col"
                  aria-sort={sortCol === "name" ? sortDir : undefined}
                >
                  <SortHeaderButton
                    label="User"
                    active={sortCol === "name"}
                    direction={sortDir}
                    onClick={() => handleSort("name", "User name")}
                  />
                </th>
                <th scope="col">Contact &amp; Channels</th>
                <th
                  scope="col"
                  aria-sort={sortCol === "orders_count" ? sortDir : undefined}
                >
                  <SortHeaderButton
                    label="Orders"
                    active={sortCol === "orders_count"}
                    direction={sortDir}
                    onClick={() => handleSort("orders_count", "Orders count")}
                  />
                </th>
                <th
                  scope="col"
                  aria-sort={sortCol === "spend" ? sortDir : undefined}
                >
                  <SortHeaderButton
                    label="Lifetime Spend"
                    active={sortCol === "spend"}
                    direction={sortDir}
                    onClick={() => handleSort("spend", "Lifetime spend")}
                  />
                </th>
                <th
                  scope="col"
                  aria-sort={sortCol === "joined" ? sortDir : undefined}
                >
                  <SortHeaderButton
                    label="Joined"
                    active={sortCol === "joined"}
                    direction={sortDir}
                    onClick={() => handleSort("joined", "Joined date")}
                  />
                </th>
                <th scope="col">Role</th>
                <th scope="col">Admin Access</th>
                <th scope="col">Message</th>
              </tr>
            </thead>
            <tbody>
              {sortedProfiles.map((p) => {
                const stats = userOrderStats.get(p.id);
                const isSelf = p.id === currentAdminId;
                const roleLocked =
                  isSelf ||
                  busyId === p.id ||
                  (!isMainAdmin && p.role === "admin");
                const perms = Array.isArray(p.admin_permissions)
                  ? p.admin_permissions
                  : [];
                return (
                  <tr key={p.id}>
                    <th scope="row">
                      <div className="flex items-center gap-2">
                        <span>{p.full_name || "Unnamed User"}</span>
                        {p.role === "admin" && p.is_main_admin && (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            <Crown className="h-2.5 w-2.5" aria-hidden="true" />
                            Main
                          </span>
                        )}
                        {isSelf && (
                          <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-[#1B75FF]">
                            You
                          </span>
                        )}
                      </div>
                      {p.default_address && (
                        <div className="max-w-44 truncate text-[11px] font-normal text-slate-400">
                          {p.default_address}
                        </div>
                      )}
                    </th>
                    <td>
                      <div className="text-xs font-semibold text-slate-800">
                        {p.email}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
                        <span>{p.phone || "No phone"}</span>
                        {p.email_notifications && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                            Email
                          </span>
                        )}
                        {p.sms_notifications && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                            SMS
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="font-bold tabular-nums">
                      {stats?.customerOrders ?? 0}
                    </td>
                    <td className="font-extrabold tabular-nums text-[#0B1F3A]">
                      {formatKsh(stats?.spend ?? 0)}
                    </td>
                    <td className="text-xs tabular-nums text-slate-500">
                      {formatOrderDate(p.created_at)}
                    </td>
                    <td>
                      <select
                        aria-label={`Role for ${p.email}`}
                        disabled={roleLocked}
                        title={
                          isSelf
                            ? "Self-role change is locked to prevent admin lockout"
                            : !isMainAdmin && p.role === "admin"
                            ? "Only the Main Admin can modify admin accounts"
                            : "Change account role"
                        }
                        value={p.role}
                        onChange={(e) => handleRoleChange(p.id, e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-[#0B1F3A] disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                      >
                        <option value="customer">customer</option>
                        <option value="rider">rider</option>
                        <option value="admin" disabled={!isMainAdmin}>
                          admin
                        </option>
                      </select>
                    </td>
                    <td>
                      {p.role !== "admin" ? (
                        <span className="text-xs text-slate-400">—</span>
                      ) : p.is_main_admin ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                          <Crown className="h-3 w-3" aria-hidden="true" />
                          All Modules
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-1 max-w-56">
                          {ALL_ADMIN_PERMISSIONS.map((perm) => {
                            const granted = perms.includes(perm);
                            const busy = busyId === `perm-${p.id}-${perm}`;
                            if (!isMainAdmin) {
                              return granted ? (
                                <span
                                  key={perm}
                                  className="rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-[#1B75FF]"
                                >
                                  {ADMIN_PERMISSION_META[perm].shortLabel}
                                </span>
                              ) : null;
                            }
                            return (
                              <button
                                key={perm}
                                type="button"
                                disabled={busy}
                                onClick={() => handleTogglePermission(p, perm)}
                                title={`${
                                  granted ? "Revoke" : "Grant"
                                } ${ADMIN_PERMISSION_META[perm].label}`}
                                aria-pressed={granted}
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold transition disabled:opacity-50 ${
                                  granted
                                    ? "border-[#1B75FF] bg-[#1B75FF] text-white hover:bg-[#145FD6]"
                                    : "border-slate-200 bg-slate-50 text-slate-500 hover:border-slate-300 hover:text-slate-700"
                                }`}
                              >
                                {!granted && (
                                  <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                                )}
                                {ADMIN_PERMISSION_META[perm].shortLabel}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </td>
                    <td>
                      <Link
                        href={`/admin/notifications?user=${p.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-[#1B75FF] hover:bg-blue-50"
                      >
                        <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                        Notify
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
