import Link from "next/link";
import { Suspense } from "react";
import { CommandBoard, QuarterTable } from "@/components/command-board";
import { buttonVariants } from "@/components/ui/button";
import { getBoard, getQuarterIndicators } from "@/lib/board";
import { byId, getLookups } from "@/lib/data";
import { t } from "@/lib/i18n";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { cn } from "@/lib/utils";

export default function CommandBoardPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-navy">{t.console.nav.dashboard}</h1>
          <p className="text-muted-foreground">Where every matter stands, what is overdue, and what is coming up this week.</p>
        </div>
        <Link href="/console/matters/new" className={cn(buttonVariants(), "h-11 px-4")}>New matter</Link>
      </div>
      {!isSupabaseConfigured ? (
        <p role="status" className="max-w-prose rounded-md border border-amber-400 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          No database is connected yet. Copy <code>.env.example</code> to <code>.env.local</code> and add your Supabase
          project&apos;s URL and anon key.
        </p>
      ) : (
        <Suspense fallback={<p className="text-muted-foreground">Loading the board…</p>}>
          <Board />
        </Suspense>
      )}
    </div>
  );
}

async function Board() {
  const [board, quarters, { people }] = await Promise.all([getBoard(), getQuarterIndicators(), getLookups()]);
  if (!board) return null;
  const person = byId(people);
  const name = (id: string | null) => (id ? person.get(id)?.name ?? "Former user" : "No one assigned");
  return (
    <div className="space-y-8">
      <CommandBoard board={board} portal="console" name={name} />
      <QuarterTable quarters={quarters} />
    </div>
  );
}
