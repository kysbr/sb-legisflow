import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { noticeHref, type Notice } from "@/lib/notifications";

/** Opening a notice marks it read, then goes to the matter or event it is about. */
export async function GET(request: Request, ctx: RouteContext<"/members/notifications/[id]/open">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  const supabase = await createClient();
  if (!user || !supabase || !/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.redirect(new URL("/members/notifications", request.url));
  }
  // Row-level security: only the user's own notices can be read or marked.
  const { data } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id)
    .is("read_at", null)
    .select("matters(ltn), event_id, type, data");
  let target = data?.[0] as unknown as Pick<Notice, "matters" | "event_id" | "type" | "data"> | undefined;
  if (!target) {
    const { data: n } = await supabase.from("notifications").select("matters(ltn), event_id, type, data").eq("id", id).maybeSingle();
    target = n as unknown as Pick<Notice, "matters" | "event_id" | "type" | "data"> | undefined;
  }
  return NextResponse.redirect(new URL(target ? noticeHref(target) : "/members/notifications", request.url));
}
