import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "admin" | "staff" | "presiding_officer" | "member";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  position: string | null;
};

export const CONSOLE_ROLES: Role[] = ["admin", "staff"];
/** Who sees the read-only Command Board in the Members Portal. */
export const BOARD_ROLES: Role[] = ["admin", "presiding_officer"];
export const MEMBER_PORTAL_ROLES: Role[] = ["admin", "staff", "presiding_officer", "member"];

/** The signed-in, active user, or null. Read once per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  if (!supabase) return null;

  // getUser() checks the session with Supabase Auth, so a revoked session is refused.
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;

  const { data: profile } = await supabase
    .from("users")
    .select("id, name, email, role, position, active")
    .eq("id", data.user.id)
    .maybeSingle();
  if (!profile?.active) return null;

  return {
    id: profile.id,
    name: profile.name,
    email: profile.email,
    role: profile.role as Role,
    position: profile.position,
  };
});

/** Where a user lands after signing in. */
export function homeFor(role: Role): string {
  return CONSOLE_ROLES.includes(role) ? "/console" : "/members";
}

/**
 * Lets the page render only for a signed-in user with one of the given roles.
 * Others go to sign-in, or to their own home if signed in with another role.
 * Row-level security still guards the data; this only keeps people off screens
 * that are not theirs.
 */
export async function requireRole(roles: Role[], path: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(path)}`);
  if (!roles.includes(user.role)) redirect(homeFor(user.role));
  return user;
}
