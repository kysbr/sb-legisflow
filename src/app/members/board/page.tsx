import type { Metadata } from "next";
import { Suspense } from "react";
import { CommandBoard, QuarterTable } from "@/components/command-board";
import { BOARD_ROLES, requireRole } from "@/lib/auth";
import { getBoard, getQuarterIndicators } from "@/lib/board";
import { byId, getLookups } from "@/lib/data";

export const metadata: Metadata = { title: "Management view" };

export default function ManagementViewPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-navy">Management view</h1>
        <p className="text-muted-foreground">
          The SB Secretary&apos;s Command Board, read-only, with quarterly indicators.
        </p>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <ManagementView />
      </Suspense>
    </div>
  );
}

async function ManagementView() {
  await requireRole(BOARD_ROLES, "/members/board");
  const [board, quarters, { people }] = await Promise.all([getBoard(), getQuarterIndicators(), getLookups()]);
  if (!board) return <p className="text-muted-foreground">The board is not available right now.</p>;
  const person = byId(people);
  const name = (id: string | null) => (id ? person.get(id)?.name ?? "Former user" : "No one assigned");
  return (
    <div className="space-y-8">
      <QuarterTable quarters={quarters} />
      <CommandBoard board={board} portal="members" name={name} />
    </div>
  );
}
