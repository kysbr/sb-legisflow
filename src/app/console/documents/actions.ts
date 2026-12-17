"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PUBLIC_DOCS_TAG } from "@/lib/public-docs";
import { CONSOLE_ROLES, getCurrentUser } from "@/lib/auth";
import {
  documentFileName, documentId, internalPath, isDocumentType, type DocumentType,
} from "@/lib/document-names";
import type { AccessLevel } from "@/lib/types";

export type UploadPlan =
  | { error: string }
  | { path: string; token: string; fileName: string; version: number; replaceId: string | null };

const ACCESS: AccessLevel[] = ["internal", "restricted", "public"];

async function consoleSession() {
  const user = await getCurrentUser();
  const supabase = await createClient();
  if (!user || !supabase || !CONSOLE_ROLES.includes(user.role)) return null;
  return { user, supabase };
}

/**
 * Decides the file's name and version, then returns a one-time link the browser
 * uploads to directly (large scans never pass through the web server).
 */
export async function prepareUpload(input: {
  matterId: string;
  docType: string;
  isFinal: boolean;
  ext: string;
}): Promise<UploadPlan> {
  const s = await consoleSession();
  if (!s) return { error: "Only the SB Secretary and legislative staff can upload files." };
  if (!isDocumentType(input.docType)) return { error: "Choose a document type." };

  const plan = await planFile(s.supabase, input.matterId, input.docType, input.isFinal, input.ext);
  if ("error" in plan) return plan;

  const { data, error } = await s.supabase.storage
    .from("internal-docs")
    .createSignedUploadUrl(plan.path, { upsert: Boolean(plan.replaceId) });
  if (error || !data) return { error: `The upload could not start: ${error?.message ?? "unknown error"}` };
  const { path, fileName, version, replaceId } = plan;
  return { path, fileName, version, replaceId, token: data.token };
}

type Supabase = NonNullable<Awaited<ReturnType<typeof createClient>>>;

type FilePlan =
  | { error: string }
  | { path: string; fileName: string; version: number; replaceId: string | null; ltn: string };

async function planFile(
  supabase: Supabase,
  matterId: string,
  docType: DocumentType,
  isFinal: boolean,
  ext: string,
): Promise<FilePlan> {
  const { data: matter } = await supabase.from("matters").select("id, ltn").eq("id", matterId).maybeSingle();
  if (!matter) return { error: "Matter not found." };

  let version = 1;
  let replaceId: string | null = null;
  if (isFinal) {
    const { data: final } = await supabase
      .from("documents").select("id, published_at, version")
      .eq("matter_id", matterId).eq("doc_type", docType).eq("is_final", true).maybeSingle();
    if (final?.published_at) {
      return { error: "The final file is published. Unpublish it first if it must be replaced." };
    }
    replaceId = final?.id ?? null;
    version = final?.version ?? 1;
  } else {
    const { data: last } = await supabase
      .from("documents").select("version")
      .eq("matter_id", matterId).eq("doc_type", docType).eq("is_final", false)
      .order("version", { ascending: false }).limit(1).maybeSingle();
    version = (last?.version ?? 0) + 1;
  }
  const fileName = documentFileName(matter.ltn, docType, isFinal, version, ext);
  return { path: internalPath(matterId, fileName), fileName, version, replaceId, ltn: matter.ltn as string };
}

/** Saves the document row once the browser has finished uploading the file. */
export async function recordUpload(input: {
  matterId: string;
  docType: string;
  isFinal: boolean;
  ext: string;
  path: string;
  title: string;
  accessLevel: string;
}): Promise<{ error?: string; ok?: string }> {
  const s = await consoleSession();
  if (!s) return { error: "Only the SB Secretary and legislative staff can upload files." };
  if (!isDocumentType(input.docType)) return { error: "Choose a document type." };
  const access = ACCESS.includes(input.accessLevel as AccessLevel) ? (input.accessLevel as AccessLevel) : "internal";
  const title = input.title.trim();
  if (!title) return { error: "Give the file a title." };

  // Recompute the plan rather than trusting the path the browser sends back.
  const plan = await planFile(s.supabase, input.matterId, input.docType, input.isFinal, input.ext);
  if ("error" in plan) return plan;
  if (plan.path !== input.path) {
    return { error: "Another version was uploaded at the same time. Please upload again." };
  }
  // Never save a record that points at a file that did not arrive.
  const { data: arrived } = await s.supabase.storage.from("internal-docs").exists(plan.path);
  if (!arrived) return { error: "The file did not finish uploading. Please try again." };

  const row = {
    title,
    access_level: access,
    file_path: plan.path,
    file_name: plan.fileName,
  };
  const { error } = plan.replaceId
    ? await s.supabase.from("documents").update(row).eq("id", plan.replaceId)
    : await s.supabase.from("documents").insert({
        ...row,
        matter_id: input.matterId,
        doc_type: input.docType,
        version: plan.version,
        is_final: input.isFinal,
      });
  if (error) return { error: error.message };

  revalidatePath(`/console/matters/${plan.ltn}`);
  revalidatePath("/console/documents");
  return { ok: `Saved as ${plan.fileName}.` };
}

const QC_KEYS = ["correct_final", "complete", "signed_attested", "metadata_complete"] as const;

/**
 * Publishes a final document: saves its metadata, copies the file to the public
 * bucket, then marks it published. Only the SB Secretary; the database refuses anyone else.
 */
export async function publishDocument(_prev: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const user = await getCurrentUser();
  const supabase = await createClient();
  if (!user || !supabase || user.role !== "admin") return { error: "Only the SB Secretary can publish documents." };

  const id = String(form.get("id"));
  const text = (k: string) => String(form.get(k) ?? "").trim();
  const { data: doc } = await supabase.from("documents").select("*").eq("id", id).maybeSingle();
  if (!doc) return { error: "Document not found." };
  if (!doc.is_final) return { error: "Only the final approved version can be published." };
  if (doc.published_at) return { error: "This document is already published." };
  if (!String(doc.file_path ?? "").toLowerCase().endsWith(".pdf")) {
    return { error: "Only PDF files can be published. Upload the signed final as a PDF." };
  }

  const qc = Object.fromEntries(QC_KEYS.map((k) => [k, form.get(`qc_${k}`) === "on"]));
  if (!QC_KEYS.every((k) => qc[k])) return { error: "Tick every quality-check item before publishing." };

  const seriesYear = Number(text("series_year"));
  const meta = {
    title: text("title"),
    number: text("number"),
    series_year: Number.isInteger(seriesYear) && seriesYear > 1900 ? seriesYear : null,
    date_approved: text("date_approved") || null,
    committee_id: text("committee_id") || null,
    subject_category: text("subject_category") || null,
    summary: text("summary") || null,
    keywords: text("keywords").split(",").map((k) => k.trim().toLowerCase()).filter(Boolean),
    access_level: "public" as const,
  };
  if (!meta.title || !meta.number || !meta.series_year || !meta.date_approved || !meta.subject_category) {
    return { error: "Title, number, series year, date approved and subject category are all needed." };
  }
  const docId = doc.doc_id ?? documentId(doc.doc_type, meta.series_year, meta.number);

  const saved = await supabase.from("documents").update({ ...meta, doc_id: docId }).eq("id", id);
  if (saved.error) {
    return { error: /doc_id/.test(saved.error.message) ? `Document ID ${docId} is already used by another document.` : saved.error.message };
  }

  // The public copy gets a fresh, readable name; the internal path is never exposed.
  const publicPath = `${meta.series_year}/${docId ?? id}-${id.slice(0, 8)}.pdf`;
  const copied = await supabase.storage
    .from("internal-docs")
    .copy(doc.file_path, publicPath, { destinationBucket: "public-docs" });
  if (copied.error) return { error: `The file could not be copied to the public site: ${copied.error.message}` };

  const published = await supabase
    .from("documents")
    .update({ published_at: new Date().toISOString(), qc_checklist: qc, public_file_path: publicPath })
    .eq("id", id);
  if (published.error) {
    await supabase.storage.from("public-docs").remove([publicPath]);
    return { error: published.error.message };
  }

  revalidatePath("/console/documents");
  // The Public Portal caches its pages; show the change there straight away.
  updateTag(PUBLIC_DOCS_TAG);
  revalidatePath("/", "layout");
  redirect(`/console/documents?published=${encodeURIComponent(docId ?? meta.title)}`);
}

/** Takes a document off the public site. The internal file and record stay. */
export async function unpublishDocument(form: FormData): Promise<void> {
  const user = await getCurrentUser();
  const supabase = await createClient();
  if (!user || !supabase || user.role !== "admin") return;

  const id = String(form.get("id"));
  const { data: doc } = await supabase.from("documents").select("public_file_path").eq("id", id).maybeSingle();
  if (!doc?.public_file_path) return;

  const { error } = await supabase
    .from("documents")
    .update({ published_at: null, published_by: null, public_file_path: null })
    .eq("id", id);
  if (!error) await supabase.storage.from("public-docs").remove([doc.public_file_path]);

  revalidatePath("/console/documents");
  // The Public Portal caches its pages; show the change there straight away.
  updateTag(PUBLIC_DOCS_TAG);
  revalidatePath("/", "layout");
}
