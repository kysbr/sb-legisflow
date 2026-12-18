"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, checkboxClass, inputClass, selectClass, textareaClass } from "@/components/form";
import { cn } from "@/lib/utils";
import {
  ACCESS_LEVELS, COMPLETENESS, PRIORITIES, REQUIRED_ACTIONS,
  type Barangay, type Committee, type MatterType, type Person,
} from "@/lib/types";
import { registerMatter, type FormState } from "../actions";

const STEPS = ["Register", "Upload", "Assign", "Route"] as const;

type Data = {
  date_received: string;
  source: string;
  type: string;
  origin_barangay_code: string;
  subject: string;
  summary: string;
  received_by: string;
  attachments_count: string;
  contact_person: string;
  completeness: Record<string, boolean>;
  missing_items: string;
  lead_committee_id: string;
  co_committee_ids: string[];
  required_action: string;
  responsible_user_id: string;
  target_date: string;
  priority: string;
  access_level: string;
  next_action: string;
};

export function NewMatterWizard({
  committees,
  people,
  types,
  barangays,
  currentUserId,
  now,
}: {
  committees: Committee[];
  people: Person[];
  types: MatterType[];
  barangays: Barangay[];
  currentUserId: string;
  now: string;
}) {
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<FormState>({});
  const [pending, startTransition] = useTransition();
  const [d, setD] = useState<Data>({
    date_received: now,
    source: "",
    type: "",
    origin_barangay_code: "",
    subject: "",
    summary: "",
    received_by: currentUserId,
    attachments_count: "0",
    contact_person: "",
    completeness: Object.fromEntries(COMPLETENESS.map((c) => [c.key, false])),
    missing_items: "",
    lead_committee_id: "",
    co_committee_ids: [],
    required_action: "review",
    responsible_user_id: "",
    target_date: "",
    priority: "normal",
    access_level: "internal",
    next_action: "",
  });
  const set = <K extends keyof Data>(k: K, v: Data[K]) => setD((prev) => ({ ...prev, [k]: v }));

  const type = types.find((t) => t.code === d.type);
  const complete = COMPLETENESS.every((c) => d.completeness[c.key]);
  const activePeople = people.filter((p) => p.active);
  const committeeName = (id: string) => committees.find((c) => c.id === id)?.name ?? "";
  const personName = (id: string) => people.find((p) => p.id === id)?.name ?? "";

  function validate(s: number): Record<string, string> {
    const e: Record<string, string> = {};
    if (s === 0) {
      if (!d.date_received) e.date_received = "Enter when the document was received.";
      if (!d.source.trim()) e.source = "Enter who submitted it.";
      if (!d.type) e.type = "Choose a document type.";
      if (type?.requires_origin && !d.origin_barangay_code) e.origin_barangay_code = "Choose the barangay it came from.";
      if (!d.subject.trim()) e.subject = "Enter the subject.";
      if (!/^\d+$/.test(d.attachments_count)) e.attachments_count = "Enter a whole number.";
    }
    if (s === 1 && !complete && !d.missing_items.trim()) {
      e.missing_items = "Note what is missing, so the source knows what to bring.";
    }
    if (s === 2 && complete) {
      if (!d.lead_committee_id) e.lead_committee_id = "Choose the lead committee.";
      if (!d.target_date) e.target_date = "Set a target date.";
    }
    return e;
  }

  function next() {
    const e = validate(step);
    setErrors(e);
    if (Object.keys(e).length) return;
    // An incomplete matter is returned, not routed, so it skips Assign.
    setStep(step === 1 && !complete ? 3 : step + 1);
  }

  function back() {
    setErrors({});
    setStep(step === 3 && !complete ? 1 : step - 1);
  }

  function submit() {
    setResult({});
    startTransition(async () => {
      const payload = {
        ...d,
        attachments_count: Number(d.attachments_count),
        origin_barangay_code: type?.requires_origin ? d.origin_barangay_code : "",
        ...(complete ? {} : { lead_committee_id: "", co_committee_ids: [] }),
      };
      const res = await registerMatter(payload);
      if (res) setResult(res);
    });
  }

  const err = (k: string) => errors[k];
  const aria = (k: string) => ({
    "aria-invalid": Boolean(errors[k]) || undefined,
    "aria-describedby": errors[k] ? `${k}-error` : undefined,
  });

  return (
    <div className="space-y-6">
      <ol className="grid grid-cols-4 gap-2" aria-label="Steps">
        {STEPS.map((label, i) => (
          <li
            key={label}
            aria-current={i === step ? "step" : undefined}
            className={cn(
              "rounded-md border-b-4 px-2 py-2 text-center text-sm font-medium",
              i === step ? "border-highlight bg-secondary" : i < step ? "border-primary" : "border-border text-muted-foreground",
              i === 2 && !complete && step > 1 && "line-through opacity-60",
            )}
          >
            <span className="block text-xs opacity-70">Step {i + 1}</span>
            {label}
          </li>
        ))}
      </ol>

      <section className="space-y-5 rounded-sm border border-rule bg-card p-4 sm:p-6" aria-labelledby="step-title">
        <h2 id="step-title" className="text-lg font-semibold">
          {STEPS[step]}
        </h2>

        {step === 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="date_received" label="Date and time received" required error={err("date_received")}>
              <input id="date_received" type="datetime-local" className={inputClass} value={d.date_received}
                onChange={(e) => set("date_received", e.target.value)} {...aria("date_received")} />
            </Field>
            <Field id="received_by" label="Received by">
              <select id="received_by" className={selectClass} value={d.received_by} onChange={(e) => set("received_by", e.target.value)}>
                {activePeople.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
            <Field id="type" label="Document type" required error={err("type")}>
              <select id="type" className={selectClass} value={d.type} onChange={(e) => set("type", e.target.value)} {...aria("type")}>
                <option value="">Choose…</option>
                {types.map((t) => <option key={t.code} value={t.code}>{t.name} ({t.code})</option>)}
              </select>
            </Field>
            {type?.requires_origin && (
              <Field id="origin_barangay_code" label="Barangay of origin" required error={err("origin_barangay_code")}
                hint={barangays.length ? undefined : "No barangays yet. Add them in Settings."}>
                <select id="origin_barangay_code" className={selectClass} value={d.origin_barangay_code}
                  onChange={(e) => set("origin_barangay_code", e.target.value)} {...aria("origin_barangay_code")}>
                  <option value="">Choose…</option>
                  {barangays.map((b) => <option key={b.code} value={b.code}>{b.name} ({b.code})</option>)}
                </select>
              </Field>
            )}
            <Field id="source" label="Source" required error={err("source")} hint="Who submitted it: an SB member, office, barangay or person."
              className="sm:col-span-2">
              <input id="source" className={inputClass} value={d.source} onChange={(e) => set("source", e.target.value)} {...aria("source")} />
            </Field>
            <Field id="subject" label="Subject" required error={err("subject")} className="sm:col-span-2">
              <input id="subject" className={inputClass} value={d.subject} onChange={(e) => set("subject", e.target.value)} {...aria("subject")} />
            </Field>
            <Field id="summary" label="Short summary" className="sm:col-span-2">
              <textarea id="summary" className={textareaClass} value={d.summary} onChange={(e) => set("summary", e.target.value)} />
            </Field>
            <Field id="attachments_count" label="Number of attachments" error={err("attachments_count")}>
              <input id="attachments_count" type="number" min={0} inputMode="numeric" className={inputClass} value={d.attachments_count}
                onChange={(e) => set("attachments_count", e.target.value)} {...aria("attachments_count")} />
            </Field>
            <Field id="contact_person" label="Contact person" hint="Office or role is enough; avoid personal phone numbers.">
              <input id="contact_person" className={inputClass} value={d.contact_person} onChange={(e) => set("contact_person", e.target.value)} />
            </Field>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <p className="rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground">
              Attaching the scanned PDF comes with the documents step. For now, check the paper copy against this list.
            </p>
            <fieldset className="space-y-3">
              <legend className="mb-2 text-sm font-medium">Completeness checklist</legend>
              {COMPLETENESS.map((c) => (
                <label key={c.key} className="flex items-center gap-3 text-base">
                  <input type="checkbox" className={checkboxClass} checked={d.completeness[c.key]}
                    onChange={(e) => set("completeness", { ...d.completeness, [c.key]: e.target.checked })} />
                  {c.label}
                </label>
              ))}
            </fieldset>
            {!complete && (
              <div className="space-y-3 rounded-md border border-amber-400 bg-amber-50 p-3">
                <p className="text-sm text-amber-900">
                  Not everything is ticked, so this matter will be registered as <strong>Returned for Completion</strong> and
                  not routed to a committee.
                </p>
                <Field id="missing_items" label="What is missing" required error={err("missing_items")}>
                  <textarea id="missing_items" className={textareaClass} value={d.missing_items}
                    onChange={(e) => set("missing_items", e.target.value)} {...aria("missing_items")} />
                </Field>
              </div>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="lead_committee_id" label="Lead committee" required error={err("lead_committee_id")}>
              <select id="lead_committee_id" className={selectClass} value={d.lead_committee_id}
                onChange={(e) => {
                  set("lead_committee_id", e.target.value);
                  set("co_committee_ids", d.co_committee_ids.filter((id) => id !== e.target.value));
                }} {...aria("lead_committee_id")}>
                <option value="">Choose…</option>
                {committees.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field id="required_action" label="Required action">
              <select id="required_action" className={selectClass} value={d.required_action} onChange={(e) => set("required_action", e.target.value)}>
                {REQUIRED_ACTIONS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
              </select>
            </Field>
            <fieldset className="space-y-2 sm:col-span-2">
              <legend className="mb-1 text-sm font-medium">Co-referral committees</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {committees.filter((c) => c.id !== d.lead_committee_id).map((c) => (
                  <label key={c.id} className="flex items-center gap-3">
                    <input type="checkbox" className={checkboxClass} checked={d.co_committee_ids.includes(c.id)}
                      onChange={(e) => set("co_committee_ids", e.target.checked
                        ? [...d.co_committee_ids, c.id]
                        : d.co_committee_ids.filter((id) => id !== c.id))} />
                    {c.name}
                  </label>
                ))}
              </div>
            </fieldset>
            <Field id="responsible_user_id" label="Responsible person" hint="Defaults to no one; usually the lead committee's chair.">
              <select id="responsible_user_id" className={selectClass} value={d.responsible_user_id} onChange={(e) => set("responsible_user_id", e.target.value)}>
                <option value="">None yet</option>
                {activePeople.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
            <Field id="target_date" label="Target date" required error={err("target_date")}>
              <input id="target_date" type="date" className={inputClass} value={d.target_date}
                onChange={(e) => set("target_date", e.target.value)} {...aria("target_date")} />
            </Field>
            <Field id="priority" label="Priority">
              <select id="priority" className={selectClass} value={d.priority} onChange={(e) => set("priority", e.target.value)}>
                {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            </Field>
            <Field id="access_level" label="Access level" hint={ACCESS_LEVELS.find((a) => a.value === d.access_level)?.hint}>
              <select id="access_level" className={selectClass} value={d.access_level} onChange={(e) => set("access_level", e.target.value)}>
                {ACCESS_LEVELS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
              </select>
            </Field>
            <Field id="next_action" label="Next action" className="sm:col-span-2" hint="What should happen next, e.g. “Committee review and report”.">
              <input id="next_action" className={inputClass} value={d.next_action} onChange={(e) => set("next_action", e.target.value)} />
            </Field>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <Summary label="Type">{type?.name} {d.origin_barangay_code && `· ${d.origin_barangay_code}`}</Summary>
              <Summary label="Source">{d.source}</Summary>
              <Summary label="Subject" wide>{d.subject}</Summary>
              {complete ? (
                <>
                  <Summary label="Lead committee">{committeeName(d.lead_committee_id)}</Summary>
                  <Summary label="Co-referral">{d.co_committee_ids.map(committeeName).join(", ") || "None"}</Summary>
                  <Summary label="Required action">{REQUIRED_ACTIONS.find((a) => a.value === d.required_action)?.label}</Summary>
                  <Summary label="Responsible">{personName(d.responsible_user_id) || "None yet"}</Summary>
                  <Summary label="Target date">{d.target_date}</Summary>
                  <Summary label="Priority">{PRIORITIES.find((p) => p.value === d.priority)?.label}</Summary>
                </>
              ) : (
                <Summary label="Missing" wide>{d.missing_items}</Summary>
              )}
            </dl>
            <p className="rounded-md bg-secondary px-3 py-2 text-sm">
              {complete
                ? "The system will generate the LTN, create a routing slip for each committee, set the status to Referred, and notify the committee members."
                : "The system will generate the LTN and record the matter as Returned for Completion. It is not routed yet."}
            </p>
            <FormMessage state={result} />
          </div>
        )}
      </section>

      <div className="flex flex-wrap justify-between gap-3">
        <Button type="button" variant="outline" className="h-11" onClick={back} disabled={step === 0 || pending}>
          Back
        </Button>
        {step < 3 ? (
          <Button type="button" className="h-11 px-6" onClick={next}>
            Next
          </Button>
        ) : (
          <Button type="button" className="h-11 px-6" onClick={submit} disabled={pending}>
            {pending ? "Saving…" : complete ? "Generate LTN and route" : "Generate LTN and return"}
          </Button>
        )}
      </div>
    </div>
  );
}

function Summary({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}
