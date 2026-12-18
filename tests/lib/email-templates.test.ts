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

const actionItem = {
  kind: "action" as const, stage: "soon" as const, daysLeft: 2, deadline: "Sun, December 20, 2026",
  ltn: "LTN-2026-ORD-001", subject: "Plastics", actNo: "ACT-2026-0004", description: "Draft the committee report",
};

test("reminders say how close the deadline is", () => {
  const soon = renderEmail({ kind: "deadline_reminder", name: "Hon. Ana", link: "https://sb.example/members/matters/LTN-2026-ORD-001", item: actionItem });
  assert.equal(soon.subject, "Due in 2 days: ACT-2026-0004");
  assert.match(soon.text, /is due in 2 days \(Sun, December 20, 2026\)/);
  assert.match(soon.text, /mark it done/);

  const late = renderEmail({ kind: "deadline_reminder", name: "Hon. Ana", link: "x", item: { ...actionItem, stage: "overdue", daysLeft: -8 } });
  assert.equal(late.subject, "Overdue (8 days): ACT-2026-0004");
  assert.match(late.text, /8 days overdue/);
  assert.match(late.text, /reason for the delay/);

  const matter = renderEmail({ kind: "deadline_reminder", name: "Staff", link: "x",
    item: { kind: "matter", stage: "today", daysLeft: 0, deadline: "today", ltn: "LTN-2026-REQ-001", subject: "Fishing gear", nextAction: "Ask MAO" } });
  assert.equal(matter.subject, "Due today: LTN-2026-REQ-001");
  assert.match(matter.text, /Next action: Ask MAO/);
});

test("the Secretary's digest groups reminders by urgency", () => {
  const m = renderEmail({
    kind: "daily_digest", name: "Secretary", link: "https://sb.example/console/actions", dateLabel: "Friday, December 18, 2026",
    items: [
      { ...actionItem, owner: "Hon. Ana" },
      { ...actionItem, actNo: "ACT-2026-0001", stage: "overdue", daysLeft: -1, owner: "Hon. Ben" },
    ],
  });
  assert.equal(m.subject, "Deadline reminders sent today: 2 (Friday, December 18, 2026)");
  assert.ok(m.text.indexOf("Overdue (1)") < m.text.indexOf("Due within 3 days (1)"));
  assert.match(m.text, /- ACT-2026-0001: Draft the committee report · Hon\. Ben · 1 day overdue/);
});

test("the weekly summary lists stages, overdue items and the week's events", () => {
  const m = renderEmail({
    kind: "weekly_summary", name: "Vice Mayor", link: "https://sb.example/members/board", weekLabel: "week of Monday, December 21, 2026",
    open: 7, counts: [{ label: "For hearing", count: 1 }], overdue: ["LTN-2026-BO-MAG2-003 Coconut buyers · 82 days overdue"],
    events: [], waiting: [], awaitingVerification: 0,
  });
  assert.equal(m.subject, "SB weekly summary: week of Monday, December 21, 2026");
  assert.match(m.text, /7 matters are open/);
  assert.match(m.text, /- For hearing: 1/);
  assert.match(m.text, /Overdue \(1\):\n- LTN-2026-BO-MAG2-003/);
  assert.match(m.text, /This week's hearings and sessions:\nNothing scheduled\./);
  assert.doesNotMatch(m.text, /verification/);
});

test("escapeHtml covers quotes", () => {
  assert.equal(escapeHtml(`<a href="x">'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&lt;/a&gt;");
});
