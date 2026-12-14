import { StatusBadge } from "@/components/status-badge";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { STATUS_CODES } from "@/lib/status";
import { t } from "@/lib/i18n";

export default function CommandBoardPage() {
  return (
    <div className="space-y-8">
      <section className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          {t.console.nav.dashboard}
        </h1>
        <p className="max-w-prose text-muted-foreground">
          Counts by status, overdue items, this week&apos;s hearings and
          sessions, and items waiting on other offices will appear here.
        </p>
        {!isSupabaseConfigured && (
          <p
            role="status"
            className="max-w-prose rounded-md border border-amber-400 bg-amber-50 px-3 py-2 text-sm text-amber-900"
          >
            No database is connected yet. Copy <code>.env.example</code> to{" "}
            <code>.env.local</code> and add your Supabase project&apos;s URL and
            anon key.
          </p>
        )}
      </section>

      <section aria-labelledby="status-codes" className="space-y-3">
        <h2 id="status-codes" className="text-lg font-semibold">
          Status codes
        </h2>
        <ul className="flex flex-wrap gap-2">
          {STATUS_CODES.map((code) => (
            <li key={code}>
              <StatusBadge code={code} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
