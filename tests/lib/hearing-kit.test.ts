import assert from "node:assert/strict";
import { test } from "node:test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { buildHearingKit, contentsOf, toWinAnsi, wrap, type KitInput } from "../../src/lib/hearing-kit.ts";

async function font() {
  const doc = await PDFDocument.create();
  return doc.embedFont(StandardFonts.Helvetica);
}

async function onePagePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.addPage([300, 300]);
  doc.addPage([300, 300]);
  return doc.save();
}

const base: KitInput = {
  letterhead: ["Republic of the Philippines", "Sangguniang Bayan"],
  title: "Hearing on the sample ordinance",
  facts: [["Date", "Dec 22, 2026"], ["Venue", "Session Hall"]],
  agenda: "1. Call to order\n2. Ñame of the barangay → discussion",
  invitees: [{ name: "Hon. Ana Sample", note: "SB Member", rsvp: "Attending", present: null }],
  record: null,
  matters: [{
    ltn: "LTN-2026-ORD-001", subject: "Sample ordinance", facts: [["Status", "For Committee Hearing"]], summary: null,
    routings: [{ to: "Committee on Laws", action: "Conduct hearing", routedAt: "Dec 1, 2026", acknowledged: "—" }],
    actions: [],
  }],
  attachments: [],
  seal: null,
  generated: "Dec 19, 2026",
};

test("characters outside the standard PDF fonts become ?", async () => {
  const f = await font();
  assert.equal(toWinAnsi(f, "Ñ “quoted” – ok → ≥"), "Ñ “quoted” – ok ? ?");
});

test("wrap keeps lines within the width and keeps blank lines", async () => {
  const f = await font();
  const lines = wrap(f, 10, "one two three four five six seven eight nine ten\n\nend", 60);
  assert.ok(lines.length > 3);
  for (const l of lines) assert.ok(f.widthOfTextAtSize(l, 10) <= 60, l);
  assert.ok(lines.includes(""));
  assert.equal(lines.at(-1), "end");
});

test("the kit has a cover, details, a summary per matter and the attendance sheet", async () => {
  const bytes = await buildHearingKit(base);
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 4);
  assert.match(doc.getTitle() ?? "", /Hearing on the sample ordinance/);
});

test("PDF files are merged in; Word files and broken files are listed instead", async () => {
  const bytes = await buildHearingKit({
    ...base,
    attachments: [
      { title: "Draft", kind: "Ordinance draft", fileName: "a.pdf", ext: "pdf", bytes: await onePagePdf() },
      { title: "Letter", kind: "Submission", fileName: "b.docx", ext: "docx", bytes: null },
      { title: "Broken", kind: "Minutes", fileName: "c.pdf", ext: "pdf", bytes: new Uint8Array([1, 2, 3]) },
    ],
  });
  const doc = await PDFDocument.load(bytes);
  // 4 kit pages + 2 merged pages + 1 "not included" page
  assert.equal(doc.getPageCount(), 7);
});

test("the contents list the page where each merged file starts", async () => {
  const entries = await contentsOf({
    ...base,
    attachments: [{ title: "Draft", kind: "Ordinance draft", fileName: "a.pdf", ext: "pdf", bytes: await onePagePdf() }],
  });
  assert.deepEqual(entries.at(-1), { label: "Ordinance draft: Draft", page: 5 });
});
