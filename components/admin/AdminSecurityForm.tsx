"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2, UserCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { AvatarUploader } from "@/components/AvatarUploader";
import type { ProfileRow } from "@/lib/types/database";

export function AdminSecurityForm({
  profile,
  roleLabel = "Admin",
  titleLabel = "Operator",
}: {
  profile: ProfileRow;
  roleLabel?: string;
  titleLabel?: string;
}) {
  const router = useRouter();
  const [fullName, setFullName] = useState(profile.full_name ?? "");
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg(null);
    setProfileError(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: fullName.trim(),
          phone: phone.trim() || null,
        })
        .eq("id", profile.id);

      if (error) {
        setProfileError(error.message);
        return;
      }
      setProfileMsg(`${titleLabel} profile updated.`);
      router.refresh();
    } finally {
      setSavingProfile(false);
    }
  };

  const updatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    setPwMsg(null);
    setPwError(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        setPwError(error.message);
        return;
      }
      setNewPassword("");
      setPwMsg(`${roleLabel} password updated successfully.`);
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <form
        onSubmit={saveProfile}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs sm:p-7"
      >
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1B75FF]">
            <UserCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-extrabold text-[#0B1F3A]">
              {titleLabel} Details
            </h2>
            <p className="text-xs text-slate-500">
              {roleLabel} contact details displayed in Urban Wash dispatch and
              fleet rosters.
            </p>
          </div>
        </div>

        <AvatarUploader profile={profile} />

        {profileError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800"
          >
            {profileError}
          </div>
        )}
        {profileMsg && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            {profileMsg}
          </div>
        )}

        <div>
          <label
            htmlFor="staff-email"
            className="mb-1 block text-xs font-bold text-slate-600"
          >
            {roleLabel} Email
          </label>
          <input
            id="staff-email"
            type="email"
            disabled
            value={profile.email}
            className="uw-input cursor-not-allowed bg-slate-50 text-sm text-slate-500"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="staff-name"
              className="mb-1 block text-xs font-bold text-slate-600"
            >
              {titleLabel} Name
            </label>
            <input
              id="staff-name"
              name="name"
              type="text"
              required
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="uw-input py-2 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="staff-phone"
              className="mb-1 block text-xs font-bold text-slate-600"
            >
              Contact Phone
            </label>
            <input
              id="staff-phone"
              name="tel"
              type="tel"
              autoComplete="tel"
              placeholder="0118 290 688"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="uw-input py-2 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingProfile}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1B75FF] px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#145FD6] disabled:opacity-60"
        >
          {savingProfile && (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          )}
          Save {titleLabel} Profile
        </button>
      </form>

      <form
        onSubmit={updatePassword}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs sm:p-7"
      >
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1B75FF]">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-extrabold text-[#0B1F3A]">
              Change {roleLabel} Password
            </h2>
            <p className="text-xs text-slate-500">
              Use a strong unique passphrase for your Urban Wash account.
            </p>
          </div>
        </div>

        {pwError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800"
          >
            {pwError}
          </div>
        )}
        {pwMsg && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            {pwMsg}
          </div>
        )}

        <div>
          <label
            htmlFor="staff-new-password"
            className="mb-1 block text-xs font-bold text-slate-600"
          >
            New Password
          </label>
          <ul
            id="staff-pw-rules"
            className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500"
          >
            <li>• 8+ characters</li>
            <li>• Uppercase &amp; lowercase</li>
            <li>• One number &amp; one symbol</li>
          </ul>
          <div className="relative">
            <input
              id="staff-new-password"
              name="new-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={8}
              pattern="(?=.*\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[\W_]).{8,}"
              aria-describedby="staff-pw-rules"
              placeholder="Create a strong password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="uw-input py-2 pr-11 text-sm"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              className="absolute right-2.5 top-2 rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={savingPassword}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1B75FF] px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#145FD6] disabled:opacity-60"
        >
          {savingPassword && (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          )}
          Update Password
        </button>
      </form>
    </div>
  );
}
