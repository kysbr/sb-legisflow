import assert from "node:assert/strict";
import { test } from "node:test";
import { STATUS_CODES } from "../../src/lib/status.ts";
import {
  BOARD_GROUPS, averageDays, countGroups, groupOf, isoWeek, manilaDate, manilaWeekday, monthStart, quarterOf, recentQuarters, weekRange,
} from "../../src/lib/board-groups.ts";

test("every status code belongs to exactly one group", () => {
  for (const code of STATUS_CODES) {
    const hits = BOARD_GROUPS.filter((g) => (g.codes as readonly string[]).includes(code));
    assert.equal(hits.length, 1, code);
  }
  assert.equal(groupOf("VAL"), "routing");
  assert.equal(groupOf("RTR"), "followup");
  assert.equal(groupOf("MAY"), "followup");
  assert.equal(groupOf("APP"), "signature");
});

test("completed counts only matters finished this month", () => {
  const counts = countGroups(
    [
      { id: "a", status_code: "STD" }, { id: "b", status_code: "REV" }, { id: "c", status_code: "REL" },
      { id: "d", status_code: "ARC" }, { id: "e", status_code: "RTR" },
    ],
    new Set(["c"]),
  );
  assert.equal(counts.review, 2);
  assert.equal(counts.completed, 1);
  assert.equal(counts.followup, 1);
  assert.equal(counts.received, 0);
});

test("dates follow Manila time", () => {
  // 17:00 UTC on Dec 31 is already Jan 1 in Manila.
  assert.equal(manilaDate(new Date("2026-12-31T17:00:00Z")), "2027-01-01");
  assert.equal(monthStart(new Date("2026-12-31T17:00:00Z")), "2026-12-31T16:00:00.000Z");
});

test("the week runs Monday to Monday", () => {
  // Friday, December 18, 2026 → Monday the 14th to Monday the 21st.
  assert.deepEqual(weekRange(new Date("2026-12-18T02:00:00Z")), {
    from: "2026-12-13T16:00:00.000Z", to: "2026-12-20T16:00:00.000Z",
  });
  // A Monday is the first day of its own week.
  assert.equal(weekRange(new Date("2026-12-14T01:00:00Z")).from, "2026-12-13T16:00:00.000Z");
});

test("quarters, newest first, crossing the year", () => {
  assert.deepEqual(recentQuarters(new Date("2027-02-10T00:00:00Z"), 3).map((q) => q.label), ["Q1 2027", "Q4 2026", "Q3 2026"]);
  const q4 = quarterOf(2026, 4);
  assert.equal(q4.from, "2026-09-30T16:00:00.000Z");
  assert.equal(q4.to, "2026-12-31T16:00:00.000Z");
});

test("average days", () => {
  assert.equal(averageDays([]), null);
  assert.equal(averageDays([
    { from: "2026-01-01T00:00:00Z", to: "2026-01-11T00:00:00Z" },
    { from: "2026-01-01T00:00:00Z", to: "2026-01-06T00:00:00Z" },
  ]), 7.5);
});

test("ISO weeks and Manila weekdays", () => {
  assert.equal(isoWeek("2026-12-18"), "2026-W51");
  assert.equal(isoWeek("2026-12-28"), "2026-W53");
  assert.equal(isoWeek("2027-01-03"), "2026-W53");
  assert.equal(isoWeek("2027-01-04"), "2027-W01");
  assert.equal(isoWeek("2025-12-29"), "2026-W01");
  // Sunday 22:00 UTC is already Monday 6 AM in Manila, when the cron runs.
  assert.equal(manilaWeekday(new Date("2026-12-20T22:00:00Z")), 0);
  assert.equal(manilaWeekday(new Date("2026-12-18T02:00:00Z")), 4);
});
