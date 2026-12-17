import assert from "node:assert/strict";
import { test } from "node:test";
import {
  defaultDocumentType, documentFileName, documentId, fileExtension, internalPath, versionLabel,
} from "../../src/lib/document-names.ts";

test("main documents follow the plan's naming", () => {
  assert.equal(documentFileName("LTN-2026-ORD-015", "ordinance", false, 1, "pdf"), "LTN-2026-ORD-015_DRAFT_v01.pdf");
  assert.equal(documentFileName("LTN-2026-ORD-015", "ordinance", false, 2, "pdf"), "LTN-2026-ORD-015_DRAFT_v02.pdf");
  assert.equal(documentFileName("LTN-2026-ORD-015", "ordinance", true, 3, "pdf"), "LTN-2026-ORD-015_FINAL_APPROVED.pdf");
  assert.equal(
    documentFileName("LTN-2026-BO-MAG2-003", "barangay_ordinance", true, 1, "pdf"),
    "LTN-2026-BO-MAG2-003_FINAL_APPROVED.pdf",
  );
});

test("supporting papers carry their type so names never collide", () => {
  assert.equal(
    documentFileName("LTN-2026-ORD-015", "committee_report", false, 1, "pdf"),
    "LTN-2026-ORD-015_COMMITTEE_REPORT_DRAFT_v01.pdf",
  );
  assert.equal(
    documentFileName("LTN-2026-ORD-015", "hearing_minutes", false, 12, "docx"),
    "LTN-2026-ORD-015_HEARING_MINUTES_DRAFT_v12.docx",
  );
});

test("only allowed file types are accepted", () => {
  assert.equal(fileExtension("Scan 01.PDF"), "pdf");
  assert.equal(fileExtension("photo.jpeg"), "jpg");
  assert.equal(fileExtension("notes.docx"), "docx");
  assert.equal(fileExtension("macro.xlsm"), null);
  assert.equal(fileExtension("noextension"), null);
});

test("helpers", () => {
  assert.equal(versionLabel(false, 7), "DRAFT_v07");
  assert.equal(defaultDocumentType("RES"), "resolution");
  assert.equal(defaultDocumentType("REQ"), "other");
  assert.equal(internalPath("abc", "f.pdf"), "abc/f.pdf");
  assert.equal(documentId("ordinance", 2026, "12"), "ORD-2026-012");
  assert.equal(documentId("resolution", 2026, "2026-45"), "RES-2026-2026-45");
  assert.equal(documentId("ordinance", 2026, " "), null);
});
