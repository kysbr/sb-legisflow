import { openInternalFile } from "@/lib/open-file";

/** Any signed-in user's link to an internal file, such as a hearing notice in the Members Portal. */
export async function GET(request: Request, ctx: RouteContext<"/files/[id]">) {
  const { id } = await ctx.params;
  return openInternalFile(request, id);
}
