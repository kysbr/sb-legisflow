"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, inputClass, selectClass } from "@/components/form";
import { createClient } from "@/lib/supabase/client";
import { DOCUMENT_TYPES, defaultDocumentType, fileExtension } from "@/lib/document-names";
import { ACCESS_LEVELS } from "@/lib/types";
import { prepareUpload, recordUpload } from "../../documents/actions";

const MAX_BYTES = 50 * 1024 * 1024;

/** Upload a draft version or the final approved file. The browser sends the file straight to storage. */
export function UploadForm({ matterId, matterType, subject }: { matterId: string; matterType: string; subject: string }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [docType, setDocType] = useState<string>(defaultDocumentType(matterType));
  const [isFinal, setIsFinal] = useState(false);
  const [title, setTitle] = useState(subject);
  const [access, setAccess] = useState("internal");
  const [state, setState] = useState<{ error?: string; ok?: string }>({});
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) return setState({ error: "Choose a file." });
    const ext = fileExtension(file.name);
    if (!ext) return setState({ error: "Upload a PDF, Word (.docx), JPG or PNG file." });
    if (file.size > MAX_BYTES) return setState({ error: "The file is larger than 50 MB. Scan at a lower resolution." });

    setState({});
    startTransition(async () => {
      const plan = await prepareUpload({ matterId, docType, isFinal, ext });
      if ("error" in plan) return setState({ error: plan.error });

      const supabase = createClient();
      if (!supabase) return setState({ error: "No database is connected." });
      const up = await supabase.storage.from("internal-docs").uploadToSignedUrl(plan.path, plan.token, file, {
        contentType: file.type || undefined,
        upsert: Boolean(plan.replaceId),
      });
      if (up.error) return setState({ error: `Upload failed: ${up.error.message}` });

      const saved = await recordUpload({ matterId, docType, isFinal, ext, path: plan.path, title, accessLevel: access });
      setState(saved);
      if (saved.ok) {
        if (fileRef.current) fileRef.current.value = "";
        router.refresh();
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field id="upload_file" label="File" hint="PDF preferred. Word, JPG and PNG are accepted for drafts. Up to 50 MB.">
        <input id="upload_file" ref={fileRef} type="file" accept=".pdf,.docx,.jpg,.jpeg,.png" className={`${inputClass} py-2`} />
      </Field>
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium">Version</legend>
        <label className="flex items-center gap-2">
          <input type="radio" name="kind" checked={!isFinal} onChange={() => setIsFinal(false)} className="size-4 accent-primary" />
          Draft (next DRAFT_vNN)
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="kind" checked={isFinal} onChange={() => setIsFinal(true)} className="size-4 accent-primary" />
          Final approved (FINAL_APPROVED)
        </label>
      </fieldset>
      <Field id="upload_type" label="Document type">
        <select id="upload_type" className={selectClass} value={docType} onChange={(e) => setDocType(e.target.value)}>
          {DOCUMENT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </Field>
      <Field id="upload_title" label="Title">
        <input id="upload_title" className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field id="upload_access" label="Access level" hint="Set to Public when you publish. Until then, keep it Internal.">
        <select id="upload_access" className={selectClass} value={access} onChange={(e) => setAccess(e.target.value)}>
          {ACCESS_LEVELS.filter((a) => a.value !== "public").map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
        </select>
      </Field>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending} className="h-11 w-full">
        {pending ? "Uploading…" : "Upload"}
      </Button>
    </form>
  );
}
