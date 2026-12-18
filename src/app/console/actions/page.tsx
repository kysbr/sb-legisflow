import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionList } from "@/components/action-list";
import { FLAGS } from "@/components/flag-badge";
import { selectClass } from "@/components/form";
import { Button, buttonVariants } from "@/components/ui/button";
import { ACTION_VIEWS, listActions, type ActionView } from "@/lib/action-items";
import { getCurrentUser } from "@/lib/auth";
import { byId, getLookups } from "@/lib/data";
import type { Flag } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Actions & deadlines" };

export default function ConsoleActionsPage({ searchParams }: PageProps<"/console/actions">) {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-navy">Actions &amp; deadlines</h1>
        <p className="text-muted-foreground">
          Every action has an owner and a deadline. Add actions from a matter&apos;s page.
        </p>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Loading actions…</p>}>
        <Actions searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function Actions({ searchParams }: { searchParams: PageProps<"/console/actions">["searchParams"] }) {
  const sp = await searchParams;
  const view = (ACTION_VIEWS.some((v) => v.value === one(sp.view)) ? one(sp.view) : "open") as ActionView;
  const flag = (one(sp.flag) in FLAGS ? one(sp.flag) : undefined) as Flag | undefined;
  const owner = one(sp.owner);
  const [user, { people }] = await Promise.all([getCurrentUser(), getLookups()]);
  const ownerId = owner === "me" ? user?.id : people.some((p) => p.id === owner) ? owner : undefined;
  const items = await listActions({ view, flag: view === "open" ? flag : undefined, ownerId });
  const person = byId(people);
  const name = (id: string | null) => (id ? person.get(id)?.name ?? "Former user" : "No owner");
  const link = (change: Record<string, string>) => {
    const p = new URLSearchParams(Object.entries({ view, flag: flag ?? "", owner, ...change }).filter(([, v]) => v));
    return `/console/actions?${p}`;
  };

  return (
    <>
      <nav aria-label="Which actions" className="flex flex-wrap gap-2">
        {ACTION_VIEWS.map((v) => (
          <Link key={v.value} href={link({ view: v.value, flag: "" })} aria-current={v.value === view ? "page" : undefined}
            className={cn(buttonVariants({ variant: v.value === view ? "default" : "outline" }), "h-10")}>
            {v.label}
          </Link>
        ))}
      </nav>

      <form className="flex flex-wrap items-end gap-3 rounded-xl border bg-card shadow-xs p-4" role="search">
        <input type="hidden" name="view" value={view} />
        <label className="space-y-1">
          <span className="text-sm font-medium">Owner</span>
          <select name="owner" defaultValue={owner} className={selectClass}>
            <option value="">Everyone</option>
            <option value="me">Mine</option>
            {people.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        {view === "open" && (
          <label className="space-y-1">
            <span className="text-sm font-medium">Flag</span>
            <select name="flag" defaultValue={flag ?? ""} className={selectClass}>
              <option value="">Any</option>
              {(Object.keys(FLAGS) as Flag[]).map((k) => <option key={k} value={k}>{FLAGS[k].label}</option>)}
            </select>
          </label>
        )}
        <Button type="submit" className="h-11">Apply</Button>
        <Link href={`/console/actions?view=${view}`} className={cn(buttonVariants({ variant: "ghost" }), "h-11")}>Clear</Link>
      </form>

      <p className="text-sm text-muted-foreground" role="status">
        {items.length} {items.length === 1 ? "action" : "actions"}
      </p>
      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-muted-foreground">No actions here.</p>
      ) : (
        <section className="rounded-xl border bg-card shadow-xs px-4" aria-label="Actions">
          <ActionList items={items} name={name} href={(a) => `/console/actions/${a.id}`} matterHref={(a) => `/console/matters/${a.ltn}`} />
        </section>
      )}
    </>
  );
}
