import { NextResponse } from "next/server";
import { processOutbox } from "@/lib/email/outbox";

/**
 * Daily safety net for email (see vercel.json): sends anything the
 * after-action send missed. Vercel calls it with the CRON_SECRET.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  return NextResponse.json(await processOutbox());
}
