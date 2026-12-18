import assert from "node:assert/strict";
import { test } from "node:test";
import { escapeHtml, renderEmail } from "../../src/lib/email/templates.ts";

const event = {
  id: "11111111-2222-3333-4444-555555555555", title: "Hearing <on> plastics", startsAt: "2026-12-22T09:00:00+08:00",
  endsAt: null, venue: "SB Session Hall", onlineLink: null, agenda: "1. Opening", status: "scheduled", sequence: 0,
  when: "Tuesday, December 22, 2026, 9:00 AM", matters: [{ ltn: "LTN-2026-ORD-001", subject: "Plastics" }],
};

test("a referral links to the matter and asks for acknowledgment", () => {
  const m = renderEmail({ kind: "new_referral", name: "Hon. Ana", appUrl: "https://sb.example", ltn: "LTN-2026-ORD-001", subject: "Plastics" });
  assert.equal(m.subject, "New referral: LTN-2026-ORD-001");
  assert.match(m.text, /Acknowledge receipt/);
  assert.match(m.html, /<a href="https:\/\/sb\.example\/members\/matters\/LTN-2026-ORD-001">/);
});

test("a status change names both statuses and the note", () => {
  const m = renderEmail({ kind: "status_changed", name: "Hon. Ana", appUrl: "https://sb.example", ltn: "LTN-2026-ORD-001",
    subject: "Plastics", from: "Committee study", to: "Hearing", note: "Set for Dec 22" });
  assert.equal(m.subject, "LTN-2026-ORD-001 is now: Hearing");
  assert.match(m.text, /from "Committee study" to "Hearing"/);
  assert.match(m.text, /Set for Dec 22/);
});

test("invitations carry a calendar file and escape HTML", () => {
  const m = renderEmail({ kind: "event_invite", name: "Hon. Ana", appUrl: "https://sb.example", event });
  assert.equal(m.subject, "Invitation: Hearing <on> plastics (Tuesday, December 22, 2026, 9:00 AM)");
  assert.ok(m.ics?.content.includes("BEGIN:VEVENT"));
  assert.match(m.html, /Hearing &lt;on&gt; plastics/);
  assert.doesNotMatch(m.html, /<on>/);
});

test("outside guests are asked to reply, with no portal link", () => {
  const m = renderEmail({ kind: "event_invite", name: "Municipal Vet", appUrl: null, event });
  assert.match(m.text, /reply to this email/);
  assert.doesNotMatch(m.text, /members\/calendar/);
});

test("a cancellation sends a cancelled calendar entry", () => {
  const m = renderEmail({ kind: "event_cancelled", name: null, appUrl: null, event: { ...event, status: "cancelled", sequence: 2 } });
  assert.match(m.subject, /^Cancelled: /);
  assert.match(m.ics!.content, /STATUS:CANCELLED/);
  assert.doesNotMatch(m.text, /Agenda/);
});

test("a new action item names the deadline and how to mark it done", () => {
  const m = renderEmail({ kind: "action_assigned", name: "Hon. Ana", appUrl: "https://sb.example", ltn: "LTN-2026-ORD-001",
    subject: "Plastics", actNo: "ACT-2026-0004", description: "Draft the committee report", deadline: "Mon, January 4, 2027" });
  assert.equal(m.subject, "New action item: ACT-2026-0004 (due Mon, January 4, 2027)");
  assert.match(m.text, /Mark done/);
  assert.match(m.text, /https:\/\/sb\.example\/members\/matters\/LTN-2026-ORD-001/);
});

test("a finished action asks the Secretary to verify it in the console", () => {
  const m = renderEmail({ kind: "action_done", name: "Secretary", appUrl: "https://sb.example", ltn: "LTN-2026-ORD-001",
    subject: "Plastics", actNo: "ACT-2026-0004", description: "Draft", by: "Hon. Ana", note: "Sent <draft>", actionId: "abc" });
  assert.equal(m.subject, "Please verify: ACT-2026-0004 is done");
  assert.match(m.text, /Hon\. Ana marked this action item done/);
  assert.match(m.html, /Sent &lt;draft&gt;/);
  assert.match(m.text, /https:\/\/sb\.example\/console\/actions\/abc/);
});

test("escapeHtml covers quotes", () => {
  assert.equal(escapeHtml(`<a href="x">'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&lt;/a&gt;");
});
