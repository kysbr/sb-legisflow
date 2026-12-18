"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, checkboxClass, textareaClass } from "@/components/form";
import { saveHearingRecord, type FormState } from "../actions";

export type RecordInvitee = { id: string; name: string; note?: string; attended: boolean | null };

/** Attendance, others present and the recommendation, saved together. */
export function HearingRecordForm({
  eventId,
  invitees,
  othersPresent,
  recommendation,
  held,
}: {
  eventId: string;
  invitees: RecordInvitee[];
  othersPresent: string | null;
  recommendation: string | null;
  held: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveHearingRecord, {});

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={eventId} />
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Present</legend>
        {invitees.length === 0 ? (
          <p className="text-sm text-muted-foreground">No one was invited. Note who attended below.</p>
        ) : (
          <ul className="divide-y divide-rule border-y border-rule">
            {invitees.map((i) => (
              <li key={i.id}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 py-2">
                  <input type="checkbox" name="present" value={i.id} defaultChecked={Boolean(i.attended)} className={checkboxClass} />
                  <span>
                    {i.name}
                    {i.note && <span className="block text-xs text-muted-foreground">{i.note}</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </fieldset>
      <Field id="others_present" label="Others present" hint="Walk-ins and resource persons who were not on the invite list, one per line.">
        <textarea id="others_present" name="others_present" defaultValue={othersPresent ?? ""} className={textareaClass} />
      </Field>
      <Field id="recommendation" label="Recommendation" hint="What the committee recommends to the full body, as agreed at the hearing.">
        <textarea id="recommendation" name="recommendation" defaultValue={recommendation ?? ""} className={textareaClass} />
      </Field>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending} className="h-11">
        {pending ? "Saving…" : held ? "Save changes" : "Save record and mark as held"}
      </Button>
    </form>
  );
}
