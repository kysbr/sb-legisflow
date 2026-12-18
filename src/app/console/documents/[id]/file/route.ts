import { openInternalFile } from "@/lib/open-file";

export async function GET(request: Request, ctx: RouteContext<"/console/documents/[id]/file">) {
  const { id } = await ctx.params;
  return openInternalFile(request, id);
}
