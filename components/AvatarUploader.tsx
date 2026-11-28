"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { UserAvatar } from "@/components/UserAvatar";
import type { ProfileRow } from "@/lib/types/database";

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const MAX_BYTES = 2 * 1024 * 1024;

export function AvatarUploader({
  profile,
  onAvatarChanged,
}: {
  profile: ProfileRow;
  onAvatarChanged?: (url: string | null) => void;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile.avatar_url);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);

    const ext = ALLOWED_TYPES[file.type];
    if (!ext) {
      setErrorMsg("Please choose a JPEG, PNG, or WebP image.");
      return;
    }

    if (file.size > MAX_BYTES) {
      setErrorMsg("Image must be 2 MB or smaller.");
      return;
    }

    setUploading(true);
    try {
      const supabase = createClient();
      const objectPath = `${profile.id}/avatar.${ext}`;

      const { error: uploadErr } = await supabase.storage
        .from("avatars")
        .upload(objectPath, file, {
          upsert: true,
          contentType: file.type,
        });

      if (uploadErr) {
        setErrorMsg(uploadErr.message);
        return;
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from("avatars").getPublicUrl(objectPath);

      const bustedUrl = `${publicUrl}?t=${Date.now()}`;
      const { error: profileErr } = await supabase
        .from("profiles")
        .update({ avatar_url: bustedUrl })
        .eq("id", profile.id);

      if (profileErr) {
        setErrorMsg(profileErr.message);
        return;
      }

      setAvatarUrl(bustedUrl);
      setStatusMsg("Profile photo updated.");
      onAvatarChanged?.(bustedUrl);
      router.refresh();
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleRemove = async () => {
    setUploading(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const supabase = createClient();
      await supabase.storage
        .from("avatars")
        .remove([
          `${profile.id}/avatar.jpg`,
          `${profile.id}/avatar.png`,
          `${profile.id}/avatar.webp`,
        ]);

      const { error } = await supabase
        .from("profiles")
        .update({ avatar_url: null })
        .eq("id", profile.id);

      if (error) {
        setErrorMsg(error.message);
        return;
      }

      setAvatarUrl(null);
      setStatusMsg("Profile photo removed.");
      onAvatarChanged?.(null);
      router.refresh();
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-[#F5F8FC] p-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <UserAvatar
            profile={{ ...profile, avatar_url: avatarUrl }}
            size="lg"
            shape="circle"
          />
          <div>
            <p className="text-sm font-bold text-[#0B1F3A]">Profile Photo</p>
            <p className="text-xs text-slate-500">
              JPEG, PNG, or WebP up to 2 MB.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="visually-hidden"
            aria-label="Upload profile photo"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-[#0B1F3A] shadow-2xs hover:border-blue-300 hover:bg-blue-50/50 disabled:opacity-60"
          >
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Camera className="h-3.5 w-3.5 text-[#1B75FF]" aria-hidden="true" />
            )}
            {avatarUrl ? "Change Photo" : "Upload Photo"}
          </button>

          {avatarUrl && (
            <button
              type="button"
              disabled={uploading}
              onClick={handleRemove}
              aria-label="Remove profile photo"
              className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Remove
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <p role="alert" className="text-xs font-semibold text-rose-700">
          {errorMsg}
        </p>
      )}
      {statusMsg && (
        <p role="status" className="text-xs font-semibold text-emerald-700">
          {statusMsg}
        </p>
      )}
    </div>
  );
}
