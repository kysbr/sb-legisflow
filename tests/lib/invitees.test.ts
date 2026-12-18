import assert from "node:assert/strict";
import { test } from "node:test";
import { formatInvitees, parseInvitees } from "../../src/lib/invitees.ts";
import { eventFileName } from "../../src/lib/document-names.ts";

test("reads names and emails, one per line, skipping blanks and repeats", () => {
  assert.deepEqual(parseInvitees("Juan dela Cruz <Juan@Example.com>\n\n  menro@example.gov.ph \n\"Ana\" <juan@example.com>"), [
    { name: "Juan dela Cruz", email: "juan@example.com" },
    { name: "", email: "menro@example.gov.ph" },
  ]);
});

test("says which line is wrong", () => {
  const r = parseInvitees("ok@example.com\nJuan dela Cruz");
  assert.equal(typeof r, "string");
  assert.match(r as string, /"Juan dela Cruz" is not an email address/);
});

test("formats back for editing", () => {
  assert.equal(formatInvitees([{ name: "Juan", email: "j@x.ph" }, { name: null, email: "m@x.ph" }]), "Juan <j@x.ph>\nm@x.ph");
});

test("event files are named by the event's Manila date", () => {
  assert.equal(eventFileName("2026-12-21T17:00:00Z", "hearing_notice", 1, "pdf"), "EVENT-2026-12-22_HEARING_NOTICE_01.pdf");
});
