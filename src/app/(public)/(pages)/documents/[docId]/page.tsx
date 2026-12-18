import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Download, ExternalLink, TriangleAlert } from "lucide-react";
import { LegalStatusBadge } from "@/components/public-docs";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { docHeading, getPublicDoc, getPublicDocIds, getPublicIndex, type RelatedDoc } from "@/lib/public-docs";
import { publicFileUrl } from "@/lib/supabase/public";

export async function generateStaticParams() {
  const ids = await getPublicDocIds();
  // Cache Components needs at least one entry to check the route at build
  // time; an unknown ID simply shows "not found".
  return (ids.length ? ids : ["ORD-0000-000"]).map((docId) => ({ docId }));
}

export async function generateMetadata({ params }: PageProps<"/documents/[docId]">): Promise<Metadata> {
  const { docId } = await params;
  const found = await getPublicDoc(docId);
  if (!found) return { title: "Document not found" };
  const { doc } = found;
  return {
    title: `${docHeading(doc)}: ${doc.title}`,
    description: doc.summary ?? `${docHeading(doc)} of the Sangguniang Bayan of Del Gallego.`,
  };
}

export default function DocumentPage({ params }: PageProps<"/documents/[docId]">) {
  return (
    <div className="space-y-6">
      <Link href="/browse" className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline">
        <ArrowLeft aria-hidden="true" className="size-4" /> All documents
      </Link>
      <Suspense fallback={<p className="text-muted-foreground">Loading the document…</p>}>
        <DocumentDetail params={params} />
      </Suspense>
    </div>
  );
}

async function DocumentDetail({ params }: { params: PageProps<"/documents/[docId]">["params"] }) {
  const { docId } = await params;
  const [found, index] = await Promise.all([getPublicDoc(docId), getPublicIndex()]);
  if (!found) notFound();
  const { doc, supersedes, supersededBy } = found;

  const committee = index.committees.find((c) => c.id === doc.committee_id)?.name;
  const category = index.categories.find((c) => c.code === doc.subject_category)?.name;
  const fileName = `${doc.doc_id ?? "document"}.pdf`;
  const viewUrl = publicFileUrl(doc.public_file_path);
  const downloadUrl = publicFileUrl(doc.public_file_path, fileName);
  const repealedBy = supersededBy.filter((d) => d.relation === "repeals");
  const amendedBy = supersededBy.filter((d) => d.relation === "amends");

  return (
    <article className="space-y-6">
      <header className="space-y-3">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{docHeading(doc)}</span>
          <LegalStatusBadge status={doc.legal_status} />
          {doc.doc_id && <span className="font-mono">{doc.doc_id}</span>}
        </p>
        <h1 className="text-3xl font-semibold text-navy sm:text-3xl">{doc.title}</h1>
      </header>

      {repealedBy.length > 0 && (
        <Notice tone="repealed" title="This document has been repealed" docs={repealedBy} verb="Repealed by" />
      )}
      {amendedBy.length > 0 && (
        <Notice tone="amended" title="This document has been amended" docs={amendedBy} verb="Amended by"
          note="Read it together with:" />
      )}
      {supersedes && (
        <p className="rounded-sm border bg-muted/60 p-4 text-sm">
          This {doc.relation === "repeals" ? "repeals" : "amends"}{" "}
          <RelatedLink doc={supersedes} />.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <a href={viewUrl} target="_blank" rel="noopener" className={cn(buttonVariants(), "h-11 gap-2 px-4")}>
          <ExternalLink aria-hidden="true" /> Open PDF
        </a>
        <a href={downloadUrl} className={cn(buttonVariants({ variant: "outline" }), "h-11 gap-2 px-4")}>
          <Download aria-hidden="true" /> Download
        </a>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
        <div className="space-y-6">
          {doc.summary && (
            <section aria-labelledby="summary" className="space-y-2">
              <h2 id="summary" className="text-lg font-semibold">Summary</h2>
              <p className="max-w-measure font-serif text-[1.05rem] leading-relaxed whitespace-pre-line">{doc.summary}</p>
            </section>
          )}
          <section aria-labelledby="pdf" className="space-y-2">
            <h2 id="pdf" className="sr-only">The document</h2>
            {/* Phones often cannot show a PDF inside a page; the buttons above always work. */}
            <object
              data={viewUrl}
              type="application/pdf"
              aria-label={`${docHeading(doc)} (PDF)`}
              className="hidden h-[80vh] w-full rounded-sm border bg-muted sm:block"
            >
              <p className="p-6 text-muted-foreground">
                Your browser cannot show the PDF here.{" "}
                <a href={viewUrl} target="_blank" rel="noopener" className="font-medium text-primary underline underline-offset-4">
                  Open the PDF
                </a>{" "}
                instead.
              </p>
            </object>
          </section>
        </div>

        <aside className="space-y-4 lg:order-none">
          <dl className="divide-y divide-rule border-y border-rule text-sm">
            <Item label="Date approved" value={formatDate(doc.date_approved)} />
            <Item label="Published on this site" value={formatDate(doc.published_at)} />
            {committee && <Item label="Committee" value={committee} />}
            {category && (
              <Item label="Subject" value={
                <Link href={`/browse?category=${doc.subject_category}`} className="text-primary underline underline-offset-4">{category}</Link>
              } />
            )}
            {doc.keywords.length > 0 && <Item label="Keywords" value={doc.keywords.join(", ")} />}
          </dl>
          <p className="text-sm text-muted-foreground">
            This copy is for reference. For a certified true copy, contact the{" "}
            <Link href="/about#certified-copies" className="text-primary underline underline-offset-4">Office of the SB Secretary</Link>.
          </p>
        </aside>
      </div>
    </article>
  );
}

function Item({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="space-y-0.5 py-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

function RelatedLink({ doc }: { doc: RelatedDoc }) {
  return (
    <Link href={`/documents/${doc.doc_id}`} className="font-medium text-primary underline underline-offset-4">
      {docHeading(doc)}: {doc.title}
    </Link>
  );
}

function Notice({ tone, title, docs, verb, note }: {
  tone: "amended" | "repealed"; title: string; docs: RelatedDoc[]; verb: string; note?: string;
}) {
  return (
    <section
      role="note"
      aria-label={title}
      className={cn(
        "flex gap-3 rounded-sm border-2 p-4",
        tone === "repealed" ? "border-zinc-400 bg-zinc-100 text-zinc-900" : "border-amber-400 bg-amber-50 text-amber-950",
      )}
    >
      <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <div className="space-y-1">
        <p className="font-semibold">{title}</p>
        {note && <p className="text-sm">{note}</p>}
        <ul className="space-y-1 text-sm">
          {docs.map((d) => (
            <li key={d.id}>{verb} <RelatedLink doc={d} /></li>
          ))}
        </ul>
      </div>
    </section>
  );
}
