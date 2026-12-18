import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from "@/lib/supabase/env";

/**
 * Keeps the Supabase session cookie fresh, and sends visitors without a
 * session to the sign-in page before they reach the Console or Members Portal.
 * This is only a quick first check: layouts confirm the user and role, and
 * row-level security guards the data itself.
 */
export async function proxy(request: NextRequest) {
  if (!isSupabaseConfigured) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
      },
    },
  });

  // Verifies the session token and refreshes it when it is about to expire.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  // The role is in app_metadata, which only the server can set, inside the signed token.
  const role = (data?.claims?.app_metadata as { role?: string } | undefined)?.role;

  const { pathname, search } = request.nextUrl;
  const isConsole = pathname === "/console" || pathname.startsWith("/console/");
  const isMembers = pathname === "/members" || pathname.startsWith("/members/");

  if ((isConsole || isMembers) && !signedIn) {
    return redirectWithCookies(request, response, "/login", `?next=${encodeURIComponent(pathname + search)}`);
  }
  // Layouts render in parallel with their pages, so a layout redirect alone would
  // still send the page. Keep non-console roles out of the Console here, first.
  if (isConsole && !CONSOLE_ROLES.has(role ?? "")) {
    return redirectWithCookies(request, response, "/members", "");
  }
  // The management view is for the Vice Mayor and the SB Secretary only.
  if ((pathname === "/members/board" || pathname.startsWith("/members/board/")) && !BOARD_ROLES.has(role ?? "")) {
    return redirectWithCookies(request, response, "/members", "");
  }

  return response;
}

const CONSOLE_ROLES = new Set(["admin", "staff"]);
const BOARD_ROLES = new Set(["admin", "presiding_officer"]);

/** Redirects while keeping any refreshed session cookies. */
function redirectWithCookies(request: NextRequest, from: NextResponse, pathname: string, search: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = search;
  const redirect = NextResponse.redirect(url);
  for (const cookie of from.cookies.getAll()) redirect.cookies.set(cookie);
  return redirect;
}

export const config = {
  matcher: ["/console/:path*", "/members/:path*", "/login"],
};
