import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/**
 * Opens an internal file through a signed link that expires in 5 minutes.
 * Row-level security decides whether this user may read the document and the file.
 */
export async function GET(request: Request, ctx: RouteContext<"/console/documents/[id]/file">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  const supabase = await createClient();
  if (!user || !supabase) return NextResponse.redirect(new URL("/login", request.url));

  const { data: doc } = await supabase.from("documents").select("file_path, file_name").eq("id", id).maybeSingle();
  if (!doc?.file_path) return new NextResponse("File not found, or you may not open it.", { status: 404 });

  const download = new URL(request.url).searchParams.get("download") === "1";
  const { data, error } = await supabase.storage
    .from("internal-docs")
    .createSignedUrl(doc.file_path, 300, download ? { download: doc.file_name ?? true } : undefined);
  if (error || !data) return new NextResponse("File not found, or you may not open it.", { status: 404 });

  return NextResponse.redirect(data.signedUrl, { headers: { "Cache-Control": "no-store" } });
}
