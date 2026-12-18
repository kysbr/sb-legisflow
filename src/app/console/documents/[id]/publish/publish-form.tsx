"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, checkboxClass, inputClass, selectClass, textareaClass } from "@/components/form";
import type { Committee } from "@/lib/types";
import { publishDocument } from "../../actions";

const QC = [
  { key: "correct_final", label: "This is the correct final version" },
  { key: "complete", label: "Complete, with all pages and annexes" },
  { key: "signed_attested", label: "Signed and attested" },
  { key: "metadata_complete", label: "The details above are correct" },
];

export function PublishForm({
  id,
  committees,
  categories,
  values,
}: {
  id: string;
  committees: Committee[];
  categories: { code: string; name: string }[];
  values: Record<"title" | "number" | "series_year" | "date_approved" | "committee_id" | "subject_category" | "keywords" | "summary", string>;
}) {
  const [state, action, pending] = useActionState(publishDocument, {});
  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="id" value={id} />
      <section className="grid gap-4 rounded-sm border border-rule bg-card p-4 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">Details shown on the public site</h2>
        <Field id="title" label="Title" required className="sm:col-span-2">
          <input id="title" name="title" defaultValue={values.title} required className={inputClass} />
        </Field>
        <Field id="number" label="Number" required hint="e.g. 12 for Ordinance No. 12">
          <input id="number" name="number" defaultValue={values.number} required className={inputClass} />
        </Field>
        <Field id="series_year" label="Series year" required>
          <input id="series_year" name="series_year" type="number" min={1900} max={2200} defaultValue={values.series_year} required className={inputClass} />
        </Field>
        <Field id="date_approved" label="Date approved" required>
          <input id="date_approved" name="date_approved" type="date" defaultValue={values.date_approved} required className={inputClass} />
        </Field>
        <Field id="committee_id" label="Committee">
          <select id="committee_id" name="committee_id" defaultValue={values.committee_id} className={selectClass}>
            <option value="">None</option>
            {committees.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field id="subject_category" label="Subject category" required>
          <select id="subject_category" name="subject_category" defaultValue={values.subject_category} required className={selectClass}>
            <option value="">Choose…</option>
            {categories.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
        </Field>
        <Field id="keywords" label="Keywords" hint="Separated by commas. Helps people find it in search.">
          <input id="keywords" name="keywords" defaultValue={values.keywords} className={inputClass} />
        </Field>
        <Field id="summary" label="Short summary" className="sm:col-span-2" hint="One or two plain sentences on what it does. No personal data.">
          <textarea id="summary" name="summary" defaultValue={values.summary} className={textareaClass} />
        </Field>
      </section>

      <fieldset className="space-y-3 rounded-sm border border-rule bg-card p-4">
        <legend className="px-1 font-semibold">Quality check</legend>
        {QC.map((q) => (
          <label key={q.key} className="flex items-center gap-3">
            <input type="checkbox" name={`qc_${q.key}`} required className={checkboxClass} />
            {q.label}
          </label>
        ))}
        <p className="text-sm text-muted-foreground">
          Publishing sets the access level to Public, puts a copy on the public site, and records your name and the time.
        </p>
      </fieldset>

      <FormMessage state={state} />
      <Button type="submit" disabled={pending} className="h-11 px-6">
        {pending ? "Publishing…" : "Publish"}
      </Button>
    </form>
  );
}
