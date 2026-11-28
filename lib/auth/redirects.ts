import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";

/**
 * Resolves the post-authentication destination based on the user's role.
 * Admins route into /admin*, riders route into /rider*, and customers never enter staff portals.
 */
export async function resolvePostAuthPath(
  supabase: SupabaseClient<Database>,
  userId: string,
  requestedNext?: string | null
): Promise<string> {
  const next = requestedNext ?? "/dashboard";
  const safeNext =
    next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();

  if (profile?.role === "admin") {
    if (safeNext.startsWith("/admin")) return safeNext;
    if (safeNext === "/dashboard/settings") return "/admin/settings";
    return "/admin";
  }

  if (profile?.role === "rider") {
    if (safeNext.startsWith("/rider")) return safeNext;
    if (safeNext === "/dashboard/settings") return "/rider/settings";
    return "/rider";
  }

  return safeNext.startsWith("/admin") || safeNext.startsWith("/rider")
    ? "/dashboard"
    : safeNext;
}
