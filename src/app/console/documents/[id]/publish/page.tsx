import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { getLookups } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { documentTypeLabel } from "@/lib/document-names";
import { PublishForm } from "./publish-form";

export const metadata: Metadata = { title: "Publish document" };

export default function PublishPage({ params }: PageProps<"/console/documents/[id]/publish">) {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
      <Publish params={params} />
    </Suspense>
  );
}

async function Publish({ params }: { params: PageProps<"/console/documents/[id]/publish">["params"] }) {
  const { id } = await params;
  const [user, supabase, { committees }] = await Promise.all([getCurrentUser(), createClient(), getLookups()]);
  if (!user || !supabase) notFound();

  const { data: doc } = await supabase
    .from("documents")
    .select("id, title, doc_type, number, series_year, date_approved, committee_id, subject_category, keywords, summary, is_final, published_at, file_name, matter_id, matters(ltn, lead_committee_id, summary)")
    .eq("id", id)
    .maybeSingle();
  if (!doc) notFound();
  const { data: categories } = await supabase.from("subject_categories").select("code, name").order("sort_order");
  const matter = doc.matters as unknown as { ltn: string; lead_committee_id: string | null; summary: string | null } | null;

  return (
    <div className="max-w-3xl space-y-6">
      <nav aria-label="Breadcrumb" className="text-sm">
        <Link href="/console/documents" className="text-primary underline underline-offset-4">Documents</Link>
        <span aria-hidden="true"> / </span>Publish
      </nav>
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-navy">Publish to the public site</h1>
        <p className="text-muted-foreground">
          {documentTypeLabel(doc.doc_type)} · <span className="font-mono text-sm">{doc.file_name}</span>
          {matter && <> · <Link className="underline underline-offset-4" href={`/console/matters/${matter.ltn}`}>{matter.ltn}</Link></>}
        </p>
      </div>

      {user.role !== "admin" ? (
        <p className="rounded-md border bg-muted px-3 py-2">Only the SB Secretary can publish documents.</p>
      ) : !doc.is_final ? (
        <p className="rounded-md border bg-muted px-3 py-2">Only the final approved version can be published. Upload it as “Final approved” first.</p>
      ) : doc.published_at ? (
        <p className="rounded-md border bg-muted px-3 py-2">This document is already published.</p>
      ) : (
        <PublishForm
          id={doc.id}
          committees={committees}
          categories={categories ?? []}
          values={{
            title: doc.title,
            number: doc.number ?? "",
            series_year: String(doc.series_year ?? new Date().getUTCFullYear()),
            date_approved: doc.date_approved ?? "",
            committee_id: doc.committee_id ?? matter?.lead_committee_id ?? "",
            subject_category: doc.subject_category ?? "",
            keywords: (doc.keywords ?? []).join(", "),
            summary: doc.summary ?? matter?.summary ?? "",
          }}
        />
      )}
    </div>
  );
}
