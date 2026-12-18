import { NextResponse } from "next/server";
import { runDaily } from "@/lib/jobs/daily";

// Sending is paced (about 2 emails a second), so allow the job time to finish.
export const maxDuration = 300;

/**
 * The daily job (see vercel.json; 6 AM Manila): deadline reminders, queued
 * emails, the Secretary's digest and, on Mondays, the weekly summary.
 * Vercel calls it with the CRON_SECRET.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  // ?summary=now sends this week's summary today, if it has not gone out yet.
  const summaryNow = new URL(request.url).searchParams.get("summary") === "now";
  return NextResponse.json(await runDaily({ summaryNow }));
}
