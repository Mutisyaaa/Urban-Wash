import React from "react";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { requireAdminContext } from "@/lib/admin/queries";
import { AdminShell } from "@/components/admin/AdminShell";
import { BrandLogo } from "@/components/BrandLogo";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile, counts } = await requireAdminContext();

  if (profile.role !== "admin") {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#F5F8FC] px-4 py-12 text-slate-900">
        <div className="mb-8">
          <BrandLogo variant="dark" />
        </div>
        <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-lg">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-blue-200 bg-[#EFF6FF] text-[#1B75FF]">
            <ShieldAlert className="h-7 w-7" aria-hidden="true" />
          </div>
          <span className="mt-4 inline-block rounded-full border border-blue-200 bg-[#EFF6FF] px-3 py-0.5 text-[11px] font-bold uppercase tracking-widest text-[#1B75FF]">
            Operations Access Control
          </span>
          <h1 className="mt-3 text-2xl font-extrabold text-[#0B1F3A]">
            Admin Clearance Required
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Signed in as{" "}
            <strong className="text-[#0B1F3A]">{profile.email}</strong> with
            role <strong className="text-[#1B75FF]">{profile.role}</strong>.
            Access to the Urban Wash Admin Console is restricted to{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-[#0B1F3A]">
              admin
            </code>{" "}
            accounts via Postgres RLS.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/dashboard"
              className="inline-flex rounded-xl bg-[#1B75FF] px-5 py-2.5 text-sm font-bold text-white shadow-sm shadow-blue-600/20 hover:bg-[#145FD6]"
            >
              Go to Customer Portal
            </Link>
            <Link
              href="/"
              className="inline-flex rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-[#0B1F3A] hover:bg-slate-50"
            >
              Public Storefront
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <AdminShell profile={profile} counts={counts}>
      {children}
    </AdminShell>
  );
}
