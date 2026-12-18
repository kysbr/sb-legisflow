/**
 * Builds the Committee Hearing Kit: one PDF with a cover and contents, the
 * hearing details and agenda, a one-page summary per matter, the attendance
 * sheet, then the attached files (each matter's latest draft, the notice,
 * submissions and minutes) merged in.
 *
 * The caller passes plain, already-formatted text and the file bytes, so this
 * file has no app imports and can be tested directly.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

export type KitMatter = {
  ltn: string;
  subject: string;
  facts: [label: string, value: string][];
  summary: string | null;
  routings: { to: string; action: string; routedAt: string; acknowledged: string }[];
  actions: { actNo: string; description: string; owner: string; deadline: string; state: string }[];
};

export type KitAttachment = {
  title: string;
  kind: string;
  fileName: string;
  /** pdf, jpg or png bytes. Null when the file could not be read or is another type. */
  bytes: Uint8Array | null;
  ext: string;
};

export type KitInput = {
  letterhead: string[];
  title: string;
  facts: [label: string, value: string][];
  agenda: string | null;
  invitees: { name: string; note: string; rsvp: string; present: boolean | null }[];
  record: { othersPresent: string | null; recommendation: string | null } | null;
  matters: KitMatter[];
  attachments: KitAttachment[];
  seal: Uint8Array | null;
  generated: string;
};

const A4: [number, number] = [595.28, 841.89];
const M = 56; // page margin
const NAVY = rgb(0x10 / 255, 0x2a / 255, 0x66 / 255);
const GOLD = rgb(0xd8 / 255, 0xa7 / 255, 0x2b / 255);
const INK = rgb(0.1, 0.12, 0.16);
const MUTED = rgb(0.38, 0.42, 0.5);
const RULE = rgb(0xc9 / 255, 0xd3 / 255, 0xe4 / 255);

type Fonts = { serif: PDFFont; serifBold: PDFFont; sans: PDFFont; sansBold: PDFFont };

/** Standard PDF fonts only cover WinAnsi; anything else becomes "?". */
export function toWinAnsi(font: PDFFont, text: string): string {
  let out = "";
  for (const ch of text.replace(/\r\n?/g, "\n").replace(/\t/g, "  ")) {
    if (ch === "\n") { out += ch; continue; }
    try {
      font.encodeText(ch);
      out += ch;
    } catch {
      out += "?";
    }
  }
  return out;
}

/** Splits text into lines no wider than `width` points. Keeps blank lines. */
export function wrap(font: PDFFont, size: number, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const para of toWinAnsi(font, text).split("\n")) {
    if (!para.trim()) { lines.push(""); continue; }
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= width) { line = next; continue; }
      if (line) lines.push(line);
      // A single word wider than the line is cut.
      let w = word;
      while (font.widthOfTextAtSize(w, size) > width && w.length > 1) {
        let cut = w.length - 1;
        while (cut > 1 && font.widthOfTextAtSize(w.slice(0, cut), size) > width) cut--;
        lines.push(w.slice(0, cut));
        w = w.slice(cut);
      }
      line = w;
    }
    if (line) lines.push(line);
  }
  return lines;
}

/** Writes pages top to bottom, adding a page when one fills up. */
class Writer {
  page!: PDFPage;
  y = 0;
  /** The cover never spills onto a new page. */
  fixed = false;
  private doc: PDFDocument;
  readonly f: Fonts;
  private heading: string;
  constructor(doc: PDFDocument, f: Fonts, heading: string) {
    this.doc = doc;
    this.f = f;
    this.heading = heading;
  }

  get width() { return A4[0] - 2 * M; }

  newPage() {
    this.page = this.doc.addPage(A4);
    this.y = A4[1] - M;
    this.page.drawRectangle({ x: 0, y: A4[1] - 6, width: A4[0], height: 6, color: GOLD });
    if (this.heading) {
      this.text(this.heading, { font: this.f.sans, size: 8, color: MUTED });
      this.y -= 6;
    }
  }

  ensure(h: number) {
    if (this.y - h < M + 20 && !this.fixed) this.newPage();
  }

  text(t: string, o: { font?: PDFFont; size?: number; color?: ReturnType<typeof rgb>; x?: number; width?: number; gap?: number } = {}) {
    const font = o.font ?? this.f.sans;
    const size = o.size ?? 10;
    const x = o.x ?? M;
    const lh = size * 1.35;
    for (const line of wrap(font, size, t, o.width ?? this.width - (x - M))) {
      this.ensure(lh);
      this.page.drawText(line, { x, y: this.y - size, size, font, color: o.color ?? INK });
      this.y -= lh;
    }
    this.y -= o.gap ?? 0;
  }

  h1(t: string) {
    this.ensure(60);
    this.text(t, { font: this.f.serifBold, size: 20, color: NAVY, gap: 4 });
    this.rule();
    this.y -= 10;
  }

  h2(t: string) {
    this.ensure(48);
    this.y -= 6;
    this.text(t, { font: this.f.sansBold, size: 10.5, color: NAVY, gap: 4 });
  }

  rule(color = RULE) {
    this.page.drawLine({ start: { x: M, y: this.y }, end: { x: A4[0] - M, y: this.y }, thickness: 0.75, color });
  }

  /** Label and value pairs in two columns. */
  facts(rows: [string, string][]) {
    for (const [label, value] of rows) {
      const lines = wrap(this.f.sans, 10, value || "—", this.width - 130);
      this.ensure(lines.length * 13.5 + 4);
      this.page.drawText(toWinAnsi(this.f.sans, label), { x: M, y: this.y - 10, size: 9, font: this.f.sans, color: MUTED });
      this.text(value || "—", { x: M + 130, width: this.width - 130 });
      this.y -= 3;
    }
  }

  /** A simple ruled table. Widths are fractions of the line. */
  table(head: string[], widths: number[], rows: string[][], opts: { minRowHeight?: number } = {}) {
    const cols = widths.map((w) => w * this.width);
    const drawHead = () => {
      this.ensure(40);
      let x = M;
      head.forEach((h, i) => {
        this.page.drawText(toWinAnsi(this.f.sansBold, h), { x: x + 3, y: this.y - 9, size: 8.5, font: this.f.sansBold, color: NAVY });
        x += cols[i];
      });
      this.y -= 14;
      this.rule(NAVY);
    };
    drawHead();
    for (const row of rows) {
      const cells = row.map((c, i) => wrap(this.f.sans, 9, c, cols[i] - 6));
      const h = Math.max(opts.minRowHeight ?? 0, Math.max(1, ...cells.map((c) => c.length)) * 12 + 8);
      if (this.y - h < M + 20) { this.newPage(); drawHead(); }
      let x = M;
      cells.forEach((lines, i) => {
        lines.forEach((line, j) => {
          this.page.drawText(line, { x: x + 3, y: this.y - 13 - j * 12, size: 9, font: this.f.sans, color: INK });
        });
        x += cols[i];
      });
      this.y -= h;
      this.rule();
    }
    this.y -= 8;
  }
}

/** The kit as PDF bytes. */
export async function buildHearingKit(input: KitInput): Promise<Uint8Array> {
  return (await compose(input)).doc.save();
}

/** The contents list as printed on the cover. */
export async function contentsOf(input: KitInput): Promise<{ label: string; page: number }[]> {
  return (await compose(input)).contents;
}

async function compose(input: KitInput) {
  const doc = await PDFDocument.create();
  doc.setTitle(`Committee Hearing Kit: ${input.title}`);
  doc.setCreator("SB LegisFlow 360");
  doc.setProducer("SB LegisFlow 360");

  const f: Fonts = {
    serif: await doc.embedFont(StandardFonts.TimesRoman),
    serifBold: await doc.embedFont(StandardFonts.TimesRomanBold),
    sans: await doc.embedFont(StandardFonts.Helvetica),
    sansBold: await doc.embedFont(StandardFonts.HelveticaBold),
  };

  // The cover is page 1; its contents list is filled in once page numbers are known.
  const cover = doc.addPage(A4);
  const contents: { label: string; page: number }[] = [];
  const w = new Writer(doc, f, `Committee Hearing Kit · ${input.title}`);
  const mark = (label: string) => contents.push({ label, page: doc.getPageCount() });

  // Hearing details and agenda
  w.newPage();
  mark("Hearing details and agenda");
  w.h1("Hearing details and agenda");
  w.facts(input.facts);
  w.h2("Agenda");
  w.text(input.agenda?.trim() || "No agenda was entered.", { color: input.agenda ? INK : MUTED });
  if (input.matters.length) {
    w.h2("Matters taken up");
    w.table(["LTN", "Subject"], [0.32, 0.68], input.matters.map((m) => [m.ltn, m.subject]));
  }
  if (input.record && (input.record.recommendation || input.record.othersPresent)) {
    w.h2("Recommendation");
    w.text(input.record.recommendation || "None recorded.", { color: input.record.recommendation ? INK : MUTED });
    if (input.record.othersPresent) {
      w.h2("Others present");
      w.text(input.record.othersPresent);
    }
  }

  // One summary per matter
  for (const m of input.matters) {
    w.newPage();
    mark(`Summary: ${m.ltn}`);
    w.text(m.ltn, { font: f.sansBold, size: 9, color: MUTED });
    w.h1(m.subject);
    w.facts(m.facts);
    if (m.summary) {
      w.h2("Summary");
      w.text(m.summary);
    }
    w.h2("Routing");
    if (m.routings.length === 0) w.text("Not routed yet.", { color: MUTED });
    else w.table(["Routed to", "Action", "Routed", "Acknowledged"], [0.32, 0.24, 0.2, 0.24], m.routings.map((r) => [r.to, r.action, r.routedAt, r.acknowledged]));
    w.h2("Action items");
    if (m.actions.length === 0) w.text("None.", { color: MUTED });
    else w.table(["No.", "Action", "Owner", "Deadline", "State"], [0.17, 0.35, 0.2, 0.15, 0.13], m.actions.map((a) => [a.actNo, a.description, a.owner, a.deadline, a.state]));
  }

  // Attendance sheet
  w.newPage();
  mark("Attendance sheet");
  w.h1("Attendance sheet");
  w.text(input.facts.slice(0, 2).map(([, v]) => v).join(" · "), { color: MUTED, gap: 8 });
  const recorded = input.invitees.some((i) => i.present !== null);
  const head = ["Name", "Position or office", recorded ? "Present" : "RSVP", "Signature"];
  const rows = input.invitees.map((i) => [i.name, i.note, recorded ? (i.present ? "Yes" : "No") : i.rsvp, ""]);
  for (let i = 0; i < Math.max(6, 16 - rows.length); i++) rows.push(["", "", "", ""]);
  w.table(head, [0.3, 0.28, 0.14, 0.28], rows, { minRowHeight: 26 });

  // Attached files
  const skipped: KitAttachment[] = [];
  for (const a of input.attachments) {
    const label = `${a.kind}: ${a.title}`;
    if (!a.bytes) { skipped.push(a); continue; }
    try {
      if (a.ext === "pdf") {
        const src = await PDFDocument.load(a.bytes, { ignoreEncryption: true });
        const pages = await doc.copyPages(src, src.getPageIndices());
        if (pages.length === 0) { skipped.push(a); continue; }
        for (const p of pages) doc.addPage(p);
        contents.push({ label, page: doc.getPageCount() - pages.length + 1 });
      } else if (a.ext === "png" || a.ext === "jpg") {
        const img = a.ext === "png" ? await doc.embedPng(a.bytes) : await doc.embedJpg(a.bytes);
        w.newPage();
        mark(label);
        w.text(label, { font: f.sansBold, size: 10, color: NAVY, gap: 6 });
        const maxW = w.width;
        const maxH = w.y - M - 24;
        const s = Math.min(maxW / img.width, maxH / img.height, 1);
        w.page.drawImage(img, { x: M, y: w.y - img.height * s, width: img.width * s, height: img.height * s });
      } else {
        skipped.push(a);
      }
    } catch {
      skipped.push(a);
    }
  }
  if (skipped.length) {
    w.newPage();
    mark("Files not included");
    w.h1("Files not included");
    w.text("These files could not be merged into the kit (for example, Word files or protected PDFs). Open them in SB LegisFlow 360.", { gap: 8 });
    w.table(["File", "Kind"], [0.65, 0.35], skipped.map((a) => [`${a.title}\n${a.fileName}`, a.kind]));
  }

  drawCover(doc, cover, f, input, contents, await embedSeal(doc, input.seal));

  // Footer on every page, including merged ones.
  const total = doc.getPageCount();
  const footer = toWinAnsi(f.sans, `Committee Hearing Kit · ${input.title}`);
  doc.getPages().forEach((p, i) => {
    const { width } = p.getSize();
    const right = `Page ${i + 1} of ${total}`;
    const text = footer.length > 90 ? `${footer.slice(0, 87)}...` : footer;
    p.drawText(text, { x: 28, y: 16, size: 7, font: f.sans, color: MUTED });
    p.drawText(right, { x: width - 28 - f.sans.widthOfTextAtSize(right, 7), y: 16, size: 7, font: f.sans, color: MUTED });
  });

  return { doc, contents };
}

async function embedSeal(doc: PDFDocument, bytes: Uint8Array | null) {
  if (!bytes) return null;
  try {
    return await doc.embedPng(bytes);
  } catch {
    return null;
  }
}

function drawCover(
  doc: PDFDocument,
  page: PDFPage,
  f: Fonts,
  input: KitInput,
  contents: { label: string; page: number }[],
  seal: Awaited<ReturnType<typeof embedSeal>>,
) {
  page.drawRectangle({ x: 0, y: A4[1] - 10, width: A4[0], height: 10, color: NAVY });
  page.drawRectangle({ x: 0, y: A4[1] - 14, width: A4[0], height: 4, color: GOLD });
  const w = new Writer(doc, f, "");
  w.fixed = true;
  w.page = page;
  w.y = A4[1] - M - 10;

  const top = w.y;
  const textX = seal ? M + 78 : M;
  if (seal) page.drawImage(seal, { x: M, y: top - 64, width: 64, height: 64 });
  for (const line of input.letterhead) w.text(line, { font: f.serif, size: 11, color: INK, x: textX });
  w.y = Math.min(w.y, top - 64) - 28;
  w.text("COMMITTEE HEARING KIT", { font: f.sansBold, size: 9, color: MUTED, gap: 4 });
  w.text(input.title, { font: f.serifBold, size: 26, color: NAVY, gap: 10 });
  w.rule(GOLD);
  w.y -= 14;
  w.facts(input.facts);
  w.y -= 18;
  w.text("Contents", { font: f.sansBold, size: 10.5, color: NAVY, gap: 4 });
  w.rule();
  w.y -= 4;
  for (const c of contents) {
    const pageNo = String(c.page);
    const label = wrap(f.sans, 10, c.label, w.width - 50)[0] ?? "";
    if (w.y < M + 40) break;
    page.drawText(label, { x: M, y: w.y - 10, size: 10, font: f.sans, color: INK });
    page.drawText(pageNo, { x: A4[0] - M - f.sans.widthOfTextAtSize(pageNo, 10), y: w.y - 10, size: 10, font: f.sans, color: INK });
    w.y -= 16;
  }
  w.y = M + 30;
  w.text(`Prepared ${input.generated} from SB LegisFlow 360. Internal: for committee members and invited resource persons.`, { size: 8, color: MUTED });
}
