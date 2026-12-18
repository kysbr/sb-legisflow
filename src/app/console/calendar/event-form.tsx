"use client";

import { useActionState, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, checkboxClass, inputClass, selectClass, textareaClass } from "@/components/form";
import { saveEvent, type FormState } from "./actions";

export type EventFormValues = {
  id?: string;
  type: string;
  title: string;
  committee_id: string;
  date: string;
  start_time: string;
  end_time: string;
  venue: string;
  online_link: string;
  agenda: string;
  matter_ids: string[];
  user_ids: string[];
  externals: string;
};

type Option = { id: string; name: string };

export function EventForm({
  values,
  types,
  committees,
  people,
  matters,
  committeeMembers,
  cancelHref,
}: {
  values: EventFormValues;
  types: readonly { value: string; label: string }[];
  committees: Option[];
  people: (Option & { role: string; position: string | null })[];
  matters: { id: string; ltn: string; subject: string }[];
  committeeMembers: Record<string, string[]>;
  cancelHref: string;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveEvent, {});
  const [committee, setCommittee] = useState(values.committee_id);
  const [invited, setInvited] = useState(() => new Set(values.user_ids));
  const [linked, setLinked] = useState(() => new Set(values.matter_ids));
  const [filter, setFilter] = useState("");

  const officials = people.filter((p) => p.role === "presiding_officer" || p.role === "member");
  const staff = people.filter((p) => p.role === "admin" || p.role === "staff");
  const shownMatters = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = q ? matters.filter((m) => `${m.ltn} ${m.subject}`.toLowerCase().includes(q)) : matters;
    // Linked matters stay visible whatever the filter says.
    return [...matters.filter((m) => linked.has(m.id) && !list.includes(m)), ...list].slice(0, 200);
  }, [filter, matters, linked]);

  const toggle = (set: Set<string>, setter: (s: Set<string>) => void, id: string) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setter(next);
  };
  const addAll = (ids: string[]) => setInvited(new Set([...invited, ...ids]));

  return (
    <form action={action} className="space-y-8">
      {values.id && <input type="hidden" name="id" value={values.id} />}

      <fieldset className="grid gap-4 rounded-sm border border-rule bg-card p-4 sm:grid-cols-2">
        <legend className="px-1 font-semibold">Event</legend>
        <Field id="type" label="Kind of event" required>
          <select id="type" name="type" defaultValue={values.type} className={selectClass}>
            {types.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </Field>
        <Field id="committee_id" label="Committee" hint="For hearings: the committee holding it.">
          <select id="committee_id" name="committee_id" value={committee} onChange={(e) => setCommittee(e.target.value)} className={selectClass}>
            <option value="">None</option>
            {committees.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field id="title" label="Title" required className="sm:col-span-2">
          <input id="title" name="title" defaultValue={values.title} required className={inputClass} />
        </Field>
        <Field id="date" label="Date" required>
          <input id="date" name="date" type="date" defaultValue={values.date} required className={inputClass} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field id="start_time" label="Starts" required>
            <input id="start_time" name="start_time" type="time" defaultValue={values.start_time} required className={inputClass} />
          </Field>
          <Field id="end_time" label="Ends">
            <input id="end_time" name="end_time" type="time" defaultValue={values.end_time} className={inputClass} />
          </Field>
        </div>
        <Field id="venue" label="Venue">
          <input id="venue" name="venue" defaultValue={values.venue} placeholder="SB Session Hall, Municipal Building" className={inputClass} />
        </Field>
        <Field id="online_link" label="Online link" hint="Optional. Zoom, Google Meet or similar.">
          <input id="online_link" name="online_link" type="url" defaultValue={values.online_link} placeholder="https://" className={inputClass} />
        </Field>
        <Field id="agenda" label="Agenda" className="sm:col-span-2">
          <textarea id="agenda" name="agenda" defaultValue={values.agenda} rows={5} className={textareaClass}
            placeholder={"1. Call to order\n2. Presentation\n3. Open forum"} />
        </Field>
      </fieldset>

      <fieldset className="space-y-3 rounded-sm border border-rule bg-card p-4">
        <legend className="px-1 font-semibold">Matters taken up</legend>
        <label className="block space-y-1">
          <span className="text-sm font-medium">Find a matter</span>
          <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="LTN or subject" className={inputClass} />
        </label>
        <p className="text-sm text-muted-foreground" role="status">{linked.size} linked</p>
        <ul className="max-h-72 space-y-1 overflow-y-auto rounded-md border p-2">
          {shownMatters.map((m) => (
            <li key={m.id}>
              <label className="flex items-start gap-3 rounded px-2 py-1.5 hover:bg-muted">
                <input type="checkbox" name="matter_ids" value={m.id} checked={linked.has(m.id)}
                  onChange={() => toggle(linked, setLinked, m.id)} className={`${checkboxClass} mt-0.5`} />
                <span><span className="font-mono text-sm">{m.ltn}</span> · {m.subject}</span>
              </label>
            </li>
          ))}
          {shownMatters.length === 0 && <li className="px-2 py-1.5 text-sm text-muted-foreground">No open matters match.</li>}
        </ul>
        {/* Linked matters hidden by the filter are still sent. */}
        {[...linked].filter((id) => !shownMatters.some((m) => m.id === id)).map((id) => (
          <input key={id} type="hidden" name="matter_ids" value={id} />
        ))}
      </fieldset>

      <fieldset className="space-y-4 rounded-sm border border-rule bg-card p-4">
        <legend className="px-1 font-semibold">Invitees</legend>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" className="h-10" disabled={!committee}
            onClick={() => addAll(committeeMembers[committee] ?? [])}>
            Add the committee&apos;s members
          </Button>
          <Button type="button" variant="outline" className="h-10" onClick={() => addAll(officials.map((p) => p.id))}>
            Add all SB members
          </Button>
          <Button type="button" variant="ghost" className="h-10" onClick={() => setInvited(new Set())}>Clear</Button>
        </div>
        <p className="text-sm text-muted-foreground" role="status">{invited.size} invited with accounts</p>
        <PeopleGroup title="Vice Mayor and SB members" people={officials} invited={invited} onToggle={(id) => toggle(invited, setInvited, id)} />
        {staff.length > 0 && (
          <PeopleGroup title="SB Office" people={staff} invited={invited} onToggle={(id) => toggle(invited, setInvited, id)} />
        )}
        <Field id="externals" label="Outside guests" hint="Resource persons and offices, one per line: Name <email>. They are listed here; email invitations come in a later update.">
          <textarea id="externals" name="externals" defaultValue={values.externals} rows={3} className={textareaClass}
            placeholder="Municipal Agriculturist <agri@example.gov.ph>" />
        </Field>
      </fieldset>

      <div className="space-y-3">
        <FormMessage state={state} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending} className="h-11 px-6">
            {pending ? "Saving…" : values.id ? "Save changes" : "Schedule event"}
          </Button>
          <a href={cancelHref} className="inline-flex h-11 items-center rounded-md px-4 text-sm font-medium hover:bg-muted">Cancel</a>
        </div>
        {values.id && (
          <p className="text-sm text-muted-foreground">
            Changing the date or time marks the event as rescheduled and asks everyone invited to answer again.
          </p>
        )}
      </div>
    </form>
  );
}

function PeopleGroup({ title, people, invited, onToggle }: {
  title: string; people: (Option & { position: string | null })[]; invited: Set<string>; onToggle: (id: string) => void;
}) {
  return (
    <div className="space-y-1">
      <p className="text-sm font-medium">{title}</p>
      <ul className="grid gap-1 sm:grid-cols-2">
        {people.map((p) => (
          <li key={p.id}>
            <label className="flex items-start gap-3 rounded px-2 py-1.5 hover:bg-muted">
              <input type="checkbox" name="user_ids" value={p.id} checked={invited.has(p.id)} onChange={() => onToggle(p.id)}
                className={`${checkboxClass} mt-0.5`} />
              <span>{p.name}{p.position && <span className="block text-sm text-muted-foreground">{p.position}</span>}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
