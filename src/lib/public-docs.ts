import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";

/**
 * Data for the Public Portal. Everything here reads the public_documents view
 * as an anonymous visitor and is cached for every visitor. Publishing or
 * unpublishing a document calls updateTag(PUBLIC_DOCS_TAG), so the site shows
 * the change straight away; otherwise entries refresh within the hour.
 */
export const PUBLIC_DOCS_TAG = "public-docs";

export const PUBLIC_TYPES = [
  { value: "ordinance", label: "Ordinances", singular: "Ordinance" },
  { value: "resolution", label: "Resolutions", singular: "Resolution" },
  { value: "barangay_ordinance", label: "Barangay ordinances", singular: "Barangay Ordinance" },
] as const;

export const LEGAL_STATUSES = [
  { value: "enacted", label: "Enacted" },
  { value: "approved", label: "Approved" },
  { value: "amended", label: "Amended" },
  { value: "repealed", label: "Repealed" },
] as const;

export type LegalStatus = (typeof LEGAL_STATUSES)[number]["value"] | "published";

export const PAGE_SIZE = 20;

export type PublicDocRow = {
  id: string;
  doc_id: string | null;
  title: string;
  doc_type: string;
  number: string | null;
  series_year: number | null;
  committee_id: string | null;
  subject_category: string | null;
  summary: string | null;
  date_approved: string | null;
  published_at: string;
  legal_status: LegalStatus;
};

export type PublicDoc = PublicDocRow & {
  keywords: string[];
  public_file_path: string;
  supersedes_document_id: string | null;
  relation: "amends" | "repeals" | null;
};

export type RelatedDoc = Pick<PublicDocRow, "id" | "doc_id" | "title" | "doc_type" | "number" | "series_year"> & {
  relation?: "amends" | "repeals" | null;
};

export type PublicFilters = {
  q?: string;
  type?: string;
  year?: string;
  category?: string;
  committee?: string;
  status?: string;
  page?: string;
};

const ROW_COLUMNS =
  "id, doc_id, title, doc_type, number, series_year, committee_id, subject_category, summary, date_approved, published_at, legal_status";

/** "Ordinance No. 3, Series of 2026", or the plain type when unnumbered. */
export function docHeading(d: Pick<PublicDocRow, "doc_type" | "number" | "series_year">): string {
  const type =
    PUBLIC_TYPES.find((t) => t.value === d.doc_type)?.singular ??
    d.doc_type.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
  if (!d.number) return type;
  return `${type} No. ${d.number}${d.series_year ? `, Series of ${d.series_year}` : ""}`;
}

export function legalStatusLabel(s: string): string {
  return LEGAL_STATUSES.find((x) => x.value === s)?.label ?? "Published";
}

export function readPublicFilters(sp: Record<string, string | string[] | undefined>): PublicFilters {
  const one = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v)?.trim().slice(0, 200) || undefined;
  };
  return {
    q: one("q"), type: one("type"), year: one("year"), category: one("category"),
    committee: one("committee"), status: one("status"), page: one("page"),
  };
}

/** Reference lists plus counts used by the home, browse and categories pages. */
export async function getPublicIndex() {
  "use cache";
  cacheTag(PUBLIC_DOCS_TAG);
  cacheLife("hours");

  const empty = {
    categories: [] as { code: string; name: string; count: number }[],
    committees: [] as { id: string; name: string }[],
    years: [] as number[],
    typeCounts: {} as Record<string, number>,
    total: 0,
  };
  const supabase = createPublicClient();
  if (!supabase) return empty;

  const [cats, committees, docs] = await Promise.all([
    supabase.from("subject_categories").select("code, name, sort_order").order("sort_order"),
    supabase.from("committees").select("id, name").eq("active", true).order("name"),
    supabase.from("public_documents").select("doc_type, series_year, subject_category").limit(10000),
  ]);
  const rows = docs.data ?? [];

  const byCategory = new Map<string, number>();
  const typeCounts: Record<string, number> = {};
  const years = new Set<number>();
  for (const r of rows) {
    if (r.subject_category) byCategory.set(r.subject_category, (byCategory.get(r.subject_category) ?? 0) + 1);
    typeCounts[r.doc_type] = (typeCounts[r.doc_type] ?? 0) + 1;
    if (r.series_year) years.add(r.series_year);
  }

  return {
    categories: (cats.data ?? []).map((c) => ({ code: c.code, name: c.name, count: byCategory.get(c.code) ?? 0 })),
    committees: committees.data ?? [],
    years: [...years].sort((a, b) => b - a),
    typeCounts,
    total: rows.length,
  };
}

/** One page of published documents matching the filters, newest approval first. */
export async function searchPublicDocs(f: PublicFilters): Promise<{ rows: PublicDocRow[]; total: number; page: number }> {
  "use cache";
  cacheTag(PUBLIC_DOCS_TAG);
  cacheLife("hours");

  const page = Math.max(1, Math.min(500, Number.parseInt(f.page ?? "1", 10) || 1));
  const supabase = createPublicClient();
  if (!supabase) return { rows: [], total: 0, page };

  let query = supabase
    .from("public_documents")
    .select(ROW_COLUMNS, { count: "exact" })
    .order("date_approved", { ascending: false, nullsFirst: false })
    .order("doc_id", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  if (f.type && PUBLIC_TYPES.some((t) => t.value === f.type)) query = query.eq("doc_type", f.type);
  if (f.year && /^\d{4}$/.test(f.year)) query = query.eq("series_year", Number(f.year));
  if (f.category && /^[a-z0-9_]{1,50}$/.test(f.category)) query = query.eq("subject_category", f.category);
  if (f.committee && /^[0-9a-f-]{36}$/i.test(f.committee)) query = query.eq("committee_id", f.committee);
  if (f.status && LEGAL_STATUSES.some((s) => s.value === f.status)) query = query.eq("legal_status", f.status);
  if (f.q) {
    // Keep letters, digits, spaces and hyphens: everything else has meaning
    // in PostgREST filter syntax or web search syntax.
    const term = f.q.replace(/[^\p{L}\p{N}\s-]/gu, " ").replace(/\s+/g, " ").trim();
    if (term) query = query.or(`search.wfts(simple)."${term}",doc_id.ilike."*${term}*"`);
  }

  const { data, count } = await query;
  return { rows: (data ?? []) as PublicDocRow[], total: count ?? 0, page };
}

/** The most recently published documents, for the home page. */
export async function getRecentDocs(limit = 6): Promise<PublicDocRow[]> {
  "use cache";
  cacheTag(PUBLIC_DOCS_TAG);
  cacheLife("hours");

  const supabase = createPublicClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("public_documents")
    .select(ROW_COLUMNS)
    .order("published_at", { ascending: false })
    .limit(limit);
  return (data ?? []) as PublicDocRow[];
}

/** Document IDs to prerender at build time. */
export async function getPublicDocIds(): Promise<string[]> {
  "use cache";
  cacheTag(PUBLIC_DOCS_TAG);
  cacheLife("hours");

  const supabase = createPublicClient();
  if (!supabase) return [];
  const { data } = await supabase.from("public_documents").select("doc_id").not("doc_id", "is", null).limit(10000);
  return (data ?? []).map((d) => d.doc_id as string);
}

/** One published document with the documents it amends or repeals, and those that amend or repeal it. */
export async function getPublicDoc(docId: string): Promise<{
  doc: PublicDoc;
  supersedes: RelatedDoc | null;
  supersededBy: RelatedDoc[];
} | null> {
  "use cache";
  cacheTag(PUBLIC_DOCS_TAG);
  cacheLife("hours");

  const supabase = createPublicClient();
  if (!supabase || !/^[A-Za-z0-9-]{1,40}$/.test(docId)) return null;

  const { data: doc } = await supabase
    .from("public_documents")
    .select(`${ROW_COLUMNS}, keywords, public_file_path, supersedes_document_id, relation`)
    .eq("doc_id", docId.toUpperCase())
    .maybeSingle<PublicDoc>();
  if (!doc) return null;

  const related = "id, doc_id, title, doc_type, number, series_year";
  const [target, later] = await Promise.all([
    doc.supersedes_document_id
      ? supabase.from("public_documents").select(related).eq("id", doc.supersedes_document_id).maybeSingle<RelatedDoc>()
      : Promise.resolve({ data: null }),
    supabase
      .from("public_documents")
      .select(`${related}, relation`)
      .eq("supersedes_document_id", doc.id)
      .order("date_approved", { ascending: true }),
  ]);

  return { doc, supersedes: target.data, supersededBy: (later.data ?? []) as RelatedDoc[] };
}

/** The Vice Mayor, SB members and committees, for the About page. */
export async function getOfficials() {
  "use cache";
  cacheTag("officials");
  cacheLife("days");

  const supabase = createPublicClient();
  if (!supabase) return { presiding: [], members: [], committees: [] };
  const [people, committees] = await Promise.all([
    supabase.from("users").select("id, name, position, role").order("name"),
    supabase.from("committees").select("id, name, chair_id").eq("active", true).order("name"),
  ]);
  const all = people.data ?? [];
  const nameOf = new Map(all.map((p) => [p.id as string, p.name as string]));
  return {
    presiding: all.filter((p) => p.role === "presiding_officer"),
    members: all.filter((p) => p.role === "member"),
    committees: (committees.data ?? []).map((c) => ({
      id: c.id as string,
      name: c.name as string,
      chair: c.chair_id ? (nameOf.get(c.chair_id) ?? null) : null,
    })),
  };
}
