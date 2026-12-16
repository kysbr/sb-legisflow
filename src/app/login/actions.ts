"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { homeFor, type Role } from "@/lib/auth";
import { t } from "@/lib/i18n";

export type SignInState = { error?: string; email?: string };

/** Only same-site paths into the Console or Members Portal, never another site. */
function safeNext(next: FormDataEntryValue | null): string | null {
  if (typeof next !== "string") return null;
  if (!/^\/(console|members)(\/|$|\?)/.test(next)) return null;
  return next;
}

export async function signIn(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: t.auth.missingFields, email };

  const supabase = await createClient();
  if (!supabase) return { error: t.auth.notConfigured, email };

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) return { error: t.auth.invalid, email };

  const { data: profile } = await supabase
    .from("users")
    .select("role, active")
    .eq("id", data.user.id)
    .maybeSingle();
  if (!profile?.active) {
    await supabase.auth.signOut();
    return { error: t.auth.inactive, email };
  }

  await supabase.rpc("record_sign_in");

  const home = homeFor(profile.role as Role);
  const next = safeNext(formData.get("next"));
  // Members asking for a Console page go to their own home instead.
  redirect(next && (home === "/console" || next.startsWith("/members")) ? next : home);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase?.auth.signOut();
  redirect("/login");
}
