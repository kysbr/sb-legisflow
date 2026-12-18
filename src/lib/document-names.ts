/**
 * File naming from the plan: {LTN}_DRAFT_v01.pdf, {LTN}_DRAFT_v02.pdf,
 * {LTN}_FINAL_APPROVED.pdf. The matter's main document (the ordinance or
 * resolution itself) uses exactly that; supporting papers add their type,
 * e.g. {LTN}_COMMITTEE_REPORT_DRAFT_v01.pdf.
 * No imports, so it can be unit-tested directly.
 */

export const DOCUMENT_TYPES = [
  { value: "ordinance", label: "Ordinance", main: true },
  { value: "resolution", label: "Resolution", main: true },
  { value: "barangay_ordinance", label: "Barangay ordinance", main: true },
  { value: "committee_report", label: "Committee report", main: false },
  { value: "hearing_notice", label: "Hearing notice", main: false },
  { value: "hearing_minutes", label: "Hearing minutes", main: false },
  { value: "stakeholder_submission", label: "Stakeholder submission", main: false },
  { value: "routing_slip", label: "Routing slip", main: false },
  { value: "correspondence", label: "Correspondence", main: false },
  { value: "attachment", label: "Attachment", main: false },
  { value: "other", label: "Other", main: false },
] as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[number]["value"];

export const ALLOWED_EXTENSIONS: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export function isDocumentType(v: string): v is DocumentType {
  return DOCUMENT_TYPES.some((t) => t.value === v);
}

export function documentTypeLabel(v: string): string {
  return DOCUMENT_TYPES.find((t) => t.value === v)?.label ?? v;
}

/** The usual main document for a matter type: ORD gives ordinance, and so on. */
export function defaultDocumentType(matterType: string): DocumentType {
  if (matterType === "ORD") return "ordinance";
  if (matterType === "RES") return "resolution";
  if (matterType === "BO") return "barangay_ordinance";
  if (matterType === "COR") return "correspondence";
  return "other";
}

/** "pdf" from "Scan 01.PDF"; null if the type is not allowed. */
export function fileExtension(fileName: string): string | null {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  return ext in ALLOWED_EXTENSIONS ? (ext === "jpeg" ? "jpg" : ext) : null;
}

export function versionLabel(isFinal: boolean, version: number): string {
  return isFinal ? "FINAL_APPROVED" : `DRAFT_v${String(version).padStart(2, "0")}`;
}

export function documentFileName(
  ltn: string,
  docType: DocumentType,
  isFinal: boolean,
  version: number,
  ext: string,
): string {
  const main = DOCUMENT_TYPES.find((t) => t.value === docType)?.main ?? false;
  const typePart = main ? "" : `_${docType.toUpperCase()}`;
  return `${ltn}${typePart}_${versionLabel(isFinal, version)}.${ext}`;
}

/** Files for a hearing or session: "EVENT-2026-12-22_HEARING_NOTICE_01.pdf" (the Manila date of the event). */
export function eventFileName(startsAt: string, docType: string, n: number, ext: string): string {
  const day = new Date(new Date(startsAt).getTime() + 8 * 3600_000).toISOString().slice(0, 10);
  return `EVENT-${day}_${docType.toUpperCase()}_${String(n).padStart(2, "0")}.${ext}`;
}

/** Storage path in internal-docs: the matter's folder, then the file name. */
export function internalPath(matterId: string, fileName: string): string {
  return `${matterId}/${fileName}`;
}

const DOC_ID_PREFIX: Partial<Record<DocumentType, string>> = {
  ordinance: "ORD",
  resolution: "RES",
  barangay_ordinance: "BO",
};

/** "ORD-2026-012" for Ordinance No. 12, s. 2026. Null when there is no number. */
export function documentId(docType: string, seriesYear: number, number: string): string | null {
  const prefix = DOC_ID_PREFIX[docType as DocumentType] ?? "DOC";
  const n = number.trim();
  if (!n) return null;
  const padded = /^\d+$/.test(n) ? n.padStart(3, "0") : n.toUpperCase().replace(/[^A-Z0-9]+/g, "-");
  return `${prefix}-${seriesYear}-${padded}`;
}
