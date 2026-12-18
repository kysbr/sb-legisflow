"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, checkboxClass, inputClass, selectClass, textareaClass } from "@/components/form";
import {
  addAction, completeAction, completeMyAction, updateAction, verifyAction, type ActionFormState,
} from "@/lib/action-item-actions";
import { PRIORITIES, type Person, type Priority } from "@/lib/types";

type Ids = { matterId: string; ltn: string };
type Option = { id: string; label: string };

export type ActionValues = {
  id?: string;
  description: string;
  owner_id: string | null;
  deadline: string | null;
  priority: Priority;
  depends_on_action_id: string | null;
  dependency: string | null;
  waiting_external: boolean;
  delay_reason?: string | null;
};

const EMPTY: ActionValues = {
  description: "", owner_id: null, deadline: null, priority: "normal",
  depends_on_action_id: null, dependency: null, waiting_external: false,
};

function ActionFields({ people, others, values, prefix }: { people: Person[]; others: Option[]; values: ActionValues; prefix: string }) {
  const id = (k: string) => `${prefix}_${k}`;
  return (
    <>
      <Field id={id("description")} label="What has to be done" required>
        <textarea id={id("description")} name="description" defaultValue={values.description} required rows={2} className={textareaClass} />
      </Field>
      <Field id={id("owner")} label="Owner" required>
        <select id={id("owner")} name="owner_id" defaultValue={values.owner_id ?? ""} required className={selectClass}>
          <option value="" disabled>Choose a person</option>
          {people.filter((p) => p.active || p.id === values.owner_id).map((p) => (
            <option key={p.id} value={p.id}>{p.name}{p.position ? ` · ${p.position}` : ""}</option>
          ))}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id={id("deadline")} label="Deadline" required>
          <input id={id("deadline")} name="deadline" type="date" defaultValue={values.deadline ?? ""} required className={inputClass} />
        </Field>
        <Field id={id("priority")} label="Priority">
          <select id={id("priority")} name="priority" defaultValue={values.priority} className={selectClass}>
            {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </Field>
      </div>
      {others.length > 0 && (
        <Field id={id("depends")} label="Waits for another action" hint="Optional. This one can only start once that one is done.">
          <select id={id("depends")} name="depends_on_action_id" defaultValue={values.depends_on_action_id ?? ""} className={selectClass}>
            <option value="">None</option>
            {others.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </Field>
      )}
      <Field id={id("dependency")} label="Other dependency" hint="Optional, e.g. &quot;Comments from the Municipal Agriculturist&quot;.">
        <input id={id("dependency")} name="dependency" defaultValue={values.dependency ?? ""} className={inputClass} />
      </Field>
      <label className="flex items-center gap-3">
        <input type="checkbox" name="waiting_external" defaultChecked={values.waiting_external} className={checkboxClass} />
        Waiting on an external office
      </label>
    </>
  );
}

export function AddActionForm({ people, others, ...ids }: Ids & { people: Person[]; others: Option[] }) {
  const [state, action, pending] = useActionState<ActionFormState, FormData>(addAction, {});
  return (
    <form action={action} className="space-y-3" key={state.ok}>
      <input type="hidden" name="matter_id" value={ids.matterId} />
      <input type="hidden" name="ltn" value={ids.ltn} />
      <ActionFields people={people} others={others} values={EMPTY} prefix="new_action" />
      <FormMessage state={state} />
      <Button type="submit" disabled={pending} className="h-11 w-full">{pending ? "Adding…" : "Add action"}</Button>
    </form>
  );
}

export function EditActionForm({ people, others, values, ltn }: { people: Person[]; others: Option[]; values: ActionValues; ltn: string }) {
  const [state, action, pending] = useActionState<ActionFormState, FormData>(updateAction, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={values.id} />
      <input type="hidden" name="ltn" value={ltn} />
      <ActionFields people={people} others={others} values={values} prefix="edit_action" />
      <Field id="delay_reason" label="Reason for delay" hint="Needed when you move the deadline later.">
        <textarea id="delay_reason" name="delay_reason" defaultValue={values.delay_reason ?? ""} rows={2} className={textareaClass} />
      </Field>
      <FormMessage state={state} />
      <Button type="submit" variant="outline" disabled={pending} className="h-11 w-full">{pending ? "Saving…" : "Save changes"}</Button>
    </form>
  );
}

function ProofSelect({ documents, id }: { documents: Option[]; id: string }) {
  if (documents.length === 0) {
    return <p className="text-sm text-muted-foreground">To attach proof, first upload the file on the matter&apos;s page.</p>;
  }
  return (
    <Field id={id} label="Proof of completion" hint="Optional. A file already uploaded to this matter.">
      <select id={id} name="proof_document_id" defaultValue="" className={selectClass}>
        <option value="">None</option>
        {documents.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
      </select>
    </Field>
  );
}

export function CompleteActionForm({ id, ltn, documents }: { id: string; ltn: string; documents: Option[] }) {
  const [state, action, pending] = useActionState<ActionFormState, FormData>(completeAction, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="ltn" value={ltn} />
      <Field id="completion_note" label="What was done" required>
        <textarea id="completion_note" name="completion_note" required rows={2} className={textareaClass} />
      </Field>
      <ProofSelect documents={documents} id="complete_proof" />
      <FormMessage state={state} />
      <Button type="submit" disabled={pending} className="h-11 w-full">{pending ? "Saving…" : "Mark done"}</Button>
    </form>
  );
}

export function VerifyActionForm({ id, ltn, documents, hasProof }: { id: string; ltn: string; documents: Option[]; hasProof: boolean }) {
  const [state, action, pending] = useActionState<ActionFormState, FormData>(verifyAction, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="ltn" value={ltn} />
      {!hasProof && <ProofSelect documents={documents} id="verify_proof" />}
      <FormMessage state={state} />
      <Button type="submit" disabled={pending} className="h-11 w-full">{pending ? "Verifying…" : "Verify: it is really done"}</Button>
    </form>
  );
}

/** Members Portal: the owner's "Mark done" with a short note. */
export function CompleteMyActionForm({ id, ltn }: { id: string; ltn: string }) {
  const [state, action, pending] = useActionState<ActionFormState, FormData>(completeMyAction, {});
  if (state.ok) return <FormMessage state={state} />;
  return (
    <details className="group">
      <summary className="cursor-pointer text-sm font-medium text-primary underline underline-offset-4">Mark done…</summary>
      <form action={action} className="mt-2 space-y-2">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="ltn" value={ltn} />
        <Field id={`done_${id}`} label="What was done" hint="The SB Secretary will check it and verify.">
          <textarea id={`done_${id}`} name="completion_note" required rows={2} className={textareaClass} />
        </Field>
        <FormMessage state={state} />
        <Button type="submit" disabled={pending} className="h-10">{pending ? "Saving…" : "Mark done"}</Button>
      </form>
    </details>
  );
}
