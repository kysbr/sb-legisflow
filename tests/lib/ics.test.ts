import assert from "node:assert/strict";
import { test } from "node:test";
import { buildIcs, foldLine, icsDate, icsFileName, icsText } from "../../src/lib/ics.ts";

const event = {
  id: "11111111-2222-3333-4444-555555555555",
  title: "Public hearing: plastics, bags; and straws",
  startsAt: "2026-12-22T09:00:00+08:00",
  endsAt: "2026-12-22T12:00:00+08:00",
  venue: "SB Session Hall",
  onlineLink: "https://meet.example.com/x",
  agenda: "1. Opening\n2. Open forum",
  status: "scheduled",
  sequence: 2,
  notes: ["Matters: LTN-2026-ORD-001"],
};

test("dates are written in UTC", () => {
  assert.equal(icsDate("2026-12-22T09:00:00+08:00"), "20261222T010000Z");
});

test("text is escaped", () => {
  assert.equal(icsText("a, b; c\\d\ne"), "a\\, b\\; c\\\\d\\ne");
});

test("long lines are folded at 75 octets without splitting characters", () => {
  const folded = foldLine(`DESCRIPTION:${"ñ".repeat(80)}`);
  for (const part of folded.split("\r\n")) assert.ok(new TextEncoder().encode(part).length <= 75);
  assert.equal(folded.replace(/\r\n /g, ""), `DESCRIPTION:${"ñ".repeat(80)}`);
});

test("an event keeps its UID and carries its sequence", () => {
  const ics = buildIcs(event, new Date("2026-12-18T00:00:00Z"));
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /\r\nUID:11111111-2222-3333-4444-555555555555@sb-legisflow\r\n/);
  assert.match(ics, /\r\nSEQUENCE:2\r\n/);
  assert.match(ics, /\r\nDTSTART:20261222T010000Z\r\nDTEND:20261222T040000Z\r\n/);
  assert.match(ics, /\r\nSUMMARY:Public hearing: plastics\\, bags\\; and straws\r\n/);
  assert.match(ics, /\r\nSTATUS:CONFIRMED\r\n/);
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
});

test("a cancelled event says so", () => {
  const ics = buildIcs({ ...event, status: "cancelled" });
  assert.match(ics, /SUMMARY:CANCELLED: /);
  assert.match(ics, /STATUS:CANCELLED/);
});

test("an event without an end lasts two hours", () => {
  assert.match(buildIcs({ ...event, endsAt: null }), /DTEND:20261222T030000Z/);
});

test("file names use the Manila date and a safe slug", () => {
  assert.equal(icsFileName("Public hearing: single-use plastics!", "2026-12-22T00:30:00+08:00"), "2026-12-22_Public-hearing-single-use-plastics.ics");
});
