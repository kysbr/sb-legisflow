import { NextResponse } from "next/server";
import { processOutbox } from "@/lib/email/outbox";

/**
 * Sends queued emails now. The daily job (/api/cron/daily) does this too;
 * this route is for sending by hand. Needs the CRON_SECRET.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  return NextResponse.json(await processOutbox());
}
