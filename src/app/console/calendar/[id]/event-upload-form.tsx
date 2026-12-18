"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, inputClass, selectClass } from "@/components/form";
import { createClient } from "@/lib/supabase/client";
import { fileExtension } from "@/lib/document-names";
import { prepareEventUpload, recordEventUpload } from "../actions";

const MAX_BYTES = 50 * 1024 * 1024;
const TYPES = [
  { value: "hearing_notice", label: "Notice" },
  { value: "attachment", label: "Agenda or attachment" },
  { value: "hearing_minutes", label: "Minutes" },
  { value: "stakeholder_submission", label: "Stakeholder submission" },
  { value: "committee_report", label: "Committee report" },
  { value: "other", label: "Other" },
];

/** Attach a file to a hearing or session. The browser sends it straight to storage. */
export function EventUploadForm({ eventId }: { eventId: string }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [docType, setDocType] = useState("hearing_notice");
  const [title, setTitle] = useState("");
  const [state, setState] = useState<{ error?: string; ok?: string }>({});
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) return setState({ error: "Choose a file." });
    const ext = fileExtension(file.name);
    if (!ext) return setState({ error: "Upload a PDF, Word (.docx), JPG or PNG file." });
    if (file.size > MAX_BYTES) return setState({ error: "The file is larger than 50 MB." });
    const name = title.trim() || TYPES.find((t) => t.value === docType)?.label || "File";

    setState({});
    startTransition(async () => {
      const plan = await prepareEventUpload({ eventId, docType, ext });
      if ("error" in plan) return setState({ error: plan.error });
      const supabase = createClient();
      if (!supabase) return setState({ error: "No database is connected." });
      const up = await supabase.storage.from("internal-docs").uploadToSignedUrl(plan.path, plan.token, file, {
        contentType: file.type || undefined,
      });
      if (up.error) return setState({ error: `Upload failed: ${up.error.message}` });
      const saved = await recordEventUpload({ eventId, docType, ext, path: plan.path, title: name });
      setState(saved);
      if (saved.ok) {
        if (fileRef.current) fileRef.current.value = "";
        setTitle("");
        router.refresh();
      }
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-3 border-t pt-4 sm:grid-cols-2">
      <Field id="event_file" label="Add a file" className="sm:col-span-2">
        <input id="event_file" ref={fileRef} type="file" accept=".pdf,.docx,.jpg,.jpeg,.png" className={`${inputClass} py-2`} />
      </Field>
      <Field id="event_file_type" label="Kind">
        <select id="event_file_type" className={selectClass} value={docType} onChange={(e) => setDocType(e.target.value)}>
          {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </Field>
      <Field id="event_file_title" label="Title" hint="Optional.">
        <input id="event_file_title" className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <div className="space-y-2 sm:col-span-2">
        <FormMessage state={state} />
        <Button type="submit" disabled={pending} className="h-11">{pending ? "Uploading…" : "Upload"}</Button>
      </div>
    </form>
  );
}
