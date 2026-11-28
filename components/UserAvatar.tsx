import React from "react";
import Image from "next/image";
import type { ProfileRow } from "@/lib/types/database";

const SIZE_CLASSES: Record<"sm" | "md" | "lg", { box: string; text: string; px: number }> = {
  sm: { box: "h-9 w-9", text: "text-xs", px: 36 },
  md: { box: "h-11 w-11", text: "text-base", px: 44 },
  lg: { box: "h-16 w-16", text: "text-xl", px: 64 },
};

export function UserAvatar({
  profile,
  size = "md",
  shape = "circle",
}: {
  profile: Pick<ProfileRow, "full_name" | "email" | "avatar_url">;
  size?: "sm" | "md" | "lg";
  shape?: "circle" | "rounded";
}) {
  const cfg = SIZE_CLASSES[size];
  const radius = shape === "circle" ? "rounded-full" : "rounded-lg";
  const displayName =
    profile.full_name?.trim() || profile.email.split("@")[0] || "User";
  const initial = displayName.charAt(0).toUpperCase();

  if (profile.avatar_url) {
    return (
      <div
        className={`relative shrink-0 overflow-hidden border border-slate-200 bg-slate-100 ${cfg.box} ${radius}`}
      >
        <Image
          src={profile.avatar_url}
          alt={`${displayName} avatar`}
          width={cfg.px}
          height={cfg.px}
          unoptimized
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center bg-gradient-to-br from-[#38BDF8] to-[#1B75FF] font-extrabold text-white shadow-xs ${cfg.box} ${cfg.text} ${radius}`}
    >
      {initial}
    </div>
  );
}
