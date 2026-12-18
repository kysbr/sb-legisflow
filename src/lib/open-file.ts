import "server-only";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/**
 * Opens an internal file through a signed link that expires in 5 minutes.
 * Row-level security decides whether this user may read the document and the file.
 */
export async function openInternalFile(request: Request, id: string): Promise<NextResponse> {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const url = new URL(request.url);
  if (!user || !supabase) {
    return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(url.pathname)}`, request.url));
  }

  const notFound = new NextResponse("File not found, or you may not open it.", { status: 404 });
  if (!/^[0-9a-f-]{36}$/i.test(id)) return notFound;
  const { data: doc } = await supabase.from("documents").select("file_path, file_name").eq("id", id).maybeSingle();
  if (!doc?.file_path) return notFound;

  const download = url.searchParams.get("download") === "1";
  const { data, error } = await supabase.storage
    .from("internal-docs")
    .createSignedUrl(doc.file_path, 300, download ? { download: doc.file_name ?? true } : undefined);
  if (error || !data) return notFound;

  return NextResponse.redirect(data.signedUrl, { headers: { "Cache-Control": "no-store" } });
}
