import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { resolvePostAuthPath } from "@/lib/auth/redirects";
import { AuthPanel } from "@/components/AuthPanel";

export const metadata: Metadata = {
  title: "Sign Up",
  description: "Create your Urban Wash Kenya customer account.",
};

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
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
      <AuthPanel initialMode="signup" nextPath={params.next} />
    </main>
  );
}
