"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, checkboxClass, inputClass, selectClass, textareaClass } from "@/components/form";
import { STATUS, STATUS_CODES, type StatusCode } from "@/lib/status";
import { PRIORITIES, type Person, type Priority } from "@/lib/types";
import { addComment, changeStatus, updateTracking, type FormState } from "../actions";

type Ids = { matterId: string; ltn: string };

function Hidden({ matterId, ltn }: Ids) {
  return (
    <>
      <input type="hidden" name="matter_id" value={matterId} />
      <input type="hidden" name="ltn" value={ltn} />
    </>
  );
}

export function ChangeStatusForm({ current, ...ids }: Ids & { current: StatusCode }) {
  const [state, action, pending] = useActionState<FormState, FormData>(changeStatus, {});
  return (
    <form action={action} className="space-y-3">
      <Hidden {...ids} />
      <Field id="status_code" label="New status">
        <select id="status_code" name="status_code" defaultValue={current} className={selectClass}>
          {STATUS_CODES.map((c) => (
            <option key={c} value={c}>
              {c} · {STATUS[c].label}
            </option>
          ))}
        </select>
      </Field>
      <Field id="status_note" label="Note" hint="Why it changed, or what was decided. Saved in the status history.">
        <textarea id="status_note" name="note" className={textareaClass} />
      </Field>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending} className="h-11 w-full">
        {pending ? "Saving…" : "Change status"}
      </Button>
    </form>
  );
}

export function TrackingForm({
  people,
  values,
  ...ids
}: Ids & {
  people: Person[];
  values: {
    next_action: string | null; target_date: string | null; priority: Priority;
    responsible_user_id: string | null; waiting_external: boolean;
  };
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateTracking, {});
  return (
    <form action={action} className="space-y-3">
      <Hidden {...ids} />
      <Field id="next_action" label="Next action">
        <input id="next_action" name="next_action" defaultValue={values.next_action ?? ""} className={inputClass} />
      </Field>
      <Field id="responsible_user_id" label="Responsible person">
        <select id="responsible_user_id" name="responsible_user_id" defaultValue={values.responsible_user_id ?? ""} className={selectClass}>
          <option value="">None</option>
          {people.filter((p) => p.active || p.id === values.responsible_user_id).map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="target_date" label="Target date">
          <input id="target_date" name="target_date" type="date" defaultValue={values.target_date ?? ""} className={inputClass} />
        </Field>
        <Field id="priority" label="Priority">
          <select id="priority" name="priority" defaultValue={values.priority} className={selectClass}>
            {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </Field>
      </div>
      <label className="flex items-center gap-3">
        <input type="checkbox" name="waiting_external" defaultChecked={values.waiting_external} className={checkboxClass} />
        Waiting on an external office
      </label>
      <FormMessage state={state} />
      <Button type="submit" variant="outline" disabled={pending} className="h-11 w-full">
        {pending ? "Saving…" : "Save tracking details"}
      </Button>
    </form>
  );
}

export function CommentForm(ids: Ids) {
  const [state, action, pending] = useActionState<FormState, FormData>(addComment, {});
  return (
    <form action={action} className="space-y-2" key={state.ok}>
      <Hidden {...ids} />
      <label htmlFor="comment" className="sr-only">Add a comment</label>
      <textarea id="comment" name="body" placeholder="Add a comment" className={textareaClass} />
      <FormMessage state={state} />
      <Button type="submit" variant="outline" disabled={pending} className="h-10">
        {pending ? "Posting…" : "Post comment"}
      </Button>
    </form>
  );
}
