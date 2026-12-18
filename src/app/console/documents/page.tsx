import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { documentTypeLabel, versionLabel } from "@/lib/document-names";
import { formatDate } from "@/lib/format";
import { unpublishDocument } from "./actions";

export const metadata: Metadata = { title: "Documents & publishing" };

type Row = {
  id: string; title: string; doc_type: string; version: number; is_final: boolean; access_level: string;
  number: string | null; series_year: number | null; uploaded_at: string; published_at: string | null;
  public_file_path: string | null; matters: { ltn: string } | null;
};

export default function DocumentsPage({ searchParams }: PageProps<"/console/documents">) {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-navy">Documents & publishing</h1>
        <p className="text-muted-foreground">
          Upload files from a matter&apos;s page. Final approved files wait here until the SB Secretary publishes them.
        </p>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Documents searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Documents({ searchParams }: { searchParams: PageProps<"/console/documents">["searchParams"] }) {
  const [sp, user, supabase] = await Promise.all([searchParams, getCurrentUser(), createClient()]);
  if (!user || !supabase) return null;
  const isAdmin = user.role === "admin";
  const cols = "id, title, doc_type, version, is_final, access_level, number, series_year, uploaded_at, published_at, public_file_path, matters(ltn)";

  const [ready, published, recent] = await Promise.all([
    supabase.from("documents").select(cols).eq("is_final", true).is("published_at", null).order("uploaded_at", { ascending: false }),
    supabase.from("documents").select(cols).not("published_at", "is", null).order("published_at", { ascending: false }),
    supabase.from("documents").select(cols).order("uploaded_at", { ascending: false }).limit(20),
  ]);
  const publishedName = typeof sp.published === "string" ? sp.published : null;

  return (
    <div className="space-y-8">
      {publishedName && (
        <p role="status" className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-emerald-900">
          Published <strong>{publishedName}</strong>. It is now on the public site.
        </p>
      )}

      <Block title="Ready to publish" empty="No final files are waiting.">
        {(ready.data as Row[] | null)?.map((d) => (
          <DocRow key={d.id} d={d}>
            {isAdmin ? (
              <Link href={`/console/documents/${d.id}/publish`} className="font-medium text-primary underline underline-offset-4">Publish…</Link>
            ) : (
              <span className="text-sm text-muted-foreground">Waiting for the SB Secretary</span>
            )}
          </DocRow>
        ))}
      </Block>

      <Block title="Published" empty="Nothing is published yet.">
        {(published.data as Row[] | null)?.map((d) => (
          <DocRow key={d.id} d={d}>
            <span className="text-sm text-emerald-800">Published {formatDate(d.published_at)}</span>
            {isAdmin && (
              <form action={unpublishDocument}>
                <input type="hidden" name="id" value={d.id} />
                <button type="submit" className="text-sm text-destructive underline underline-offset-4">Unpublish</button>
              </form>
            )}
          </DocRow>
        ))}
      </Block>

      <Block title="Recent uploads" empty="No files uploaded yet.">
        {(recent.data as Row[] | null)?.map((d) => (
          <DocRow key={d.id} d={d}>
            <span className="text-sm text-muted-foreground">{formatDate(d.uploaded_at)}</span>
          </DocRow>
        ))}
      </Block>
    </div>
  );
}

function Block({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] | undefined }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children?.length ? (
        <ul className="divide-y rounded-xl border bg-card shadow-xs">{children}</ul>
      ) : (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">{empty}</p>
      )}
    </section>
  );
}

function DocRow({ d, children }: { d: Row; children: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <p className="font-medium">{d.title}</p>
        <p className="text-sm text-muted-foreground">
          {documentTypeLabel(d.doc_type)}
          {d.number && ` No. ${d.number}`}{d.series_year && `, s. ${d.series_year}`} · {versionLabel(d.is_final, d.version)} · {d.access_level}
          {d.matters && (
            <> · <Link href={`/console/matters/${d.matters.ltn}`} className="underline underline-offset-4">{d.matters.ltn}</Link></>
          )}
        </p>
      </div>
      <div className="flex items-center gap-4">
        <a href={`/console/documents/${d.id}/file`} target="_blank" rel="noopener" className="text-sm underline underline-offset-4">Open</a>
        {children}
      </div>
    </li>
  );
}
