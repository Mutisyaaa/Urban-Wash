import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { resolvePostAuthPath } from "@/lib/auth/redirects";
import { AuthPanel } from "@/components/AuthPanel";

export const metadata: Metadata = {
  title: "Login",
  description: "Sign in to your Urban Wash account.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const destination = await resolvePostAuthPath(supabase, user.id, params.next);
    if (destination.startsWith("/admin") || destination.startsWith("/rider")) {
      redirect(destination);
    }
  }

  return (
    <main className="flex-1 bg-[#F5F8FC] py-10 px-4 sm:px-6 lg:px-8">
      <AuthPanel
        initialMode="login"
        nextPath={params.next}
        callbackError={params.error === "auth_callback_failed"}
      />
    </main>
  );
}
