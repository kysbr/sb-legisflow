import "server-only";
import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from "./env";

/**
 * Supabase client for the Public Portal. It never reads cookies, so it always
 * acts as an anonymous visitor (even when an SB account is signed in) and its
 * results can be cached and shared between visitors.
 * Returns null while no Supabase project is connected.
 */
export function createPublicClient() {
  if (!isSupabaseConfigured) return null;
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/** Address of a file in the public-docs bucket. With a name, the browser downloads it. */
export function publicFileUrl(path: string, downloadAs?: string): string {
  const url = `${supabaseUrl}/storage/v1/object/public/public-docs/${path.split("/").map(encodeURIComponent).join("/")}`;
  return downloadAs ? `${url}?download=${encodeURIComponent(downloadAs)}` : url;
}
