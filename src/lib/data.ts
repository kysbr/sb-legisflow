import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Barangay, Committee, MatterType, Person } from "@/lib/types";

/**
 * Reference lists used across the Console. Every read runs as the signed-in
 * user, so row-level security applies.
 */
export async function getLookups() {
  const supabase = await createClient();
  if (!supabase) return { committees: [], people: [], types: [], barangays: [] };
  const [committees, people, types, barangays] = await Promise.all([
    supabase.from("committees").select("id, name, chair_id").eq("active", true).order("name"),
    supabase.from("users").select("id, name, role, position, active").order("name"),
    supabase.from("matter_types").select("code, name, requires_origin").eq("active", true).order("code"),
    supabase.from("barangays").select("code, name").eq("active", true).order("name"),
  ]);
  return {
    committees: (committees.data ?? []) as Committee[],
    people: (people.data ?? []) as Person[],
    types: (types.data ?? []) as MatterType[],
    barangays: (barangays.data ?? []) as Barangay[],
  };
}

export function byId<T extends { id: string }>(rows: T[]): Map<string, T> {
  return new Map(rows.map((r) => [r.id, r]));
}
