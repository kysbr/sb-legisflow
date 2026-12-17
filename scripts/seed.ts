/**
 * Loads sample data into the Supabase project in .env.local:
 * 9 sample accounts, 6 committees, 8 matters, 3 published ordinances,
 * 2 upcoming hearings with invites, and sample PDF files in storage.
 *
 *   npm run seed
 *
 * Every sample account uses the password in SEED_PASSWORD (.env.local).
 * Safe to run again: accounts are updated, and the matters, documents and
 * events are only added if the registry is still empty.
 * All names are fictional; replace the sample accounts before real use.
 */
import { createClient } from "@supabase/supabase-js";
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const password = process.env.SEED_PASSWORD;

if (!url || !serviceKey) {
  fail("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env.local");
}
if (!password || password.length < 10) {
  fail("Set SEED_PASSWORD in .env.local (at least 10 characters) for the sample accounts");
}

const db = createClient(url!, serviceKey!, { auth: { persistSession: false, autoRefreshToken: false } });

const DOMAIN = "sb-delgallego.test";

const ACCOUNTS = [
  { key: "secretary", name: "Sample SB Secretary", role: "admin", position: "Secretary to the Sangguniang Bayan" },
  { key: "records", name: "Sample Records Officer", role: "staff", position: "Legislative Staff" },
  { key: "vicemayor", name: "Hon. Sample Vice Mayor", role: "presiding_officer", position: "Vice Mayor / Presiding Officer" },
  { key: "member.a", name: "Hon. Ana Sample", role: "member", position: "SB Member" },
  { key: "member.b", name: "Hon. Ben Sample", role: "member", position: "SB Member" },
  { key: "member.c", name: "Hon. Carla Sample", role: "member", position: "SB Member" },
  { key: "member.d", name: "Hon. Dan Sample", role: "member", position: "SB Member" },
  { key: "member.e", name: "Hon. Ella Sample", role: "member", position: "SB Member" },
  { key: "member.f", name: "Hon. Fred Sample", role: "member", position: "SB Member" },
] as const;

type Key = (typeof ACCOUNTS)[number]["key"];

// Committee -> [chair, members...]
const COMMITTEES: [string, Key, Key[]][] = [
  ["Laws and Ordinances", "member.a", ["member.b", "member.c"]],
  ["Agriculture", "member.b", ["member.a", "member.d"]],
  ["Trade and Industry", "member.c", ["member.e", "member.f"]],
  ["Health", "member.d", ["member.e", "member.a"]],
  ["Environment", "member.e", ["member.f", "member.b"]],
  ["Appropriations", "member.f", ["member.c", "member.d"]],
];

async function isEmpty(table: string): Promise<boolean> {
  const { count, error } = await db.from(table).select("*", { count: "exact", head: true });
  if (error) fail(`Count ${table}: ${error.message}`);
  if (count) console.log(`  ${table}: already has ${count} rows, skipped`);
  return !count;
}

function fail(msg: string): never {
  console.error(`✖ ${msg}`);
  process.exit(1);
}

/**
 * Stops the script on a Supabase error; otherwise returns the data. Writes
 * without .select() return no data, which is fine when the result is unused.
 */
function check<R extends { data: unknown; error: { message: string } | null }>(
  res: R,
  what: string,
): NonNullable<R["data"]> {
  if (res.error) fail(`${what}: ${res.error.message}`);
  return res.data as NonNullable<R["data"]>;
}

/** A date n days from today in Manila, as YYYY-MM-DD. */
function daysFromToday(n: number): string {
  const manila = new Date(Date.now() + 8 * 3600_000);
  manila.setUTCDate(manila.getUTCDate() + n);
  return manila.toISOString().slice(0, 10);
}

async function upsertAccounts(): Promise<Record<Key, string>> {
  const existing = check(await db.auth.admin.listUsers({ perPage: 1000 }), "List accounts").users;
  const ids = {} as Record<Key, string>;
  for (const a of ACCOUNTS) {
    const email = `${a.key}@${DOMAIN}`;
    const attrs = {
      password: password!,
      email_confirm: true,
      user_metadata: { name: a.name, position: a.position },
      app_metadata: { role: a.role },
    };
    const found = existing.find((u) => u.email === email);
    const user = found
      ? check(await db.auth.admin.updateUserById(found.id, attrs), `Update ${email}`).user
      : check(await db.auth.admin.createUser({ email, ...attrs }), `Create ${email}`).user;
    if (!user) fail(`No account returned for ${email}`);
    ids[a.key] = user.id;
    // The auth trigger creates the row on first sign-up; keep it in step on re-runs.
    check(
      await db.from("users").update({ name: a.name, role: a.role, position: a.position, active: true }).eq("id", user.id),
      `Update profile ${email}`,
    );
    console.log(`  ${found ? "updated" : "created"} ${email} (${a.role})`);
  }
  return ids;
}

async function upsertCommittees(ids: Record<Key, string>): Promise<Record<string, string>> {
  const committees: Record<string, string> = {};
  for (const [name, chair, members] of COMMITTEES) {
    const row = check(
      await db.from("committees").upsert({ name, chair_id: ids[chair] }, { onConflict: "name" }).select("id").single(),
      `Committee ${name}`,
    );
    committees[name] = row.id;
    const memberships = [
      { committee_id: row.id, user_id: ids[chair], member_role: "chair" },
      ...members.map((m) => ({ committee_id: row.id, user_id: ids[m], member_role: "member" })),
    ];
    check(
      await db.from("committee_members").upsert(memberships, { onConflict: "committee_id,user_id" }),
      `Members of ${name}`,
    );
  }
  console.log(`  ${COMMITTEES.length} committees with chairs and members`);
  return committees;
}

async function seedRegistry(ids: Record<Key, string>, c: Record<string, string>) {
  check(
    await db.from("barangays").upsert({ code: "MAG2", name: "Magais II" }, { onConflict: "code" }),
    "Barangay MAG2",
  );

  const base = { received_by: ids.secretary, created_by: ids.secretary };
  // Inserted one by one so LTN numbers come out in this order.
  const MATTERS: Record<string, unknown>[] = [
    {
      ...base, type: "BO", origin_barangay_code: "MAG2", source: "Sangguniang Barangay of Magais II",
      subject: "Barangay ordinance setting curfew hours for minors",
      date_received: "2026-02-10T09:15:00+08:00", lead_committee_id: c["Laws and Ordinances"],
      status_code: "CLS", next_action: "None — review completed",
    },
    {
      ...base, type: "BO", origin_barangay_code: "MAG2", source: "Sangguniang Barangay of Magais II",
      subject: "Barangay revenue code amendment",
      date_received: "2026-04-02T10:30:00+08:00", lead_committee_id: c["Laws and Ordinances"],
      status_code: "ARC", next_action: "None — archived",
    },
    {
      ...base, type: "BO", origin_barangay_code: "MAG2", source: "Sangguniang Barangay of Magais II",
      subject: "Regulation of Coconut Buyers",
      summary: "Barangay Magais II ordinance requiring coconut buyers to register and post buying prices, submitted for SB review.",
      date_received: "2026-08-20T08:45:00+08:00", attachments_count: 2, contact_person: "Barangay Secretary, Magais II",
      lead_committee_id: c["Laws and Ordinances"], co_committee_ids: [c["Agriculture"]],
      required_action: "review", status_code: "REF", next_action: "Committee review and report",
      responsible_user_id: ids["member.a"], target_date: "2026-09-30", priority: "high",
    },
    {
      ...base, type: "ORD", source: "Hon. Ella Sample",
      subject: "Proposed ordinance regulating single-use plastics",
      summary: "Bans single-use plastic bags and polystyrene food containers in commercial establishments, with a six-month transition.",
      date_received: "2026-10-05T14:00:00+08:00", attachments_count: 1,
      lead_committee_id: c["Environment"], co_committee_ids: [c["Trade and Industry"]],
      required_action: "hearing", status_code: "HEA", next_action: "Conduct public hearing",
      responsible_user_id: ids["member.e"], target_date: daysFromToday(10), priority: "normal",
    },
    {
      ...base, type: "ORD", source: "Hon. Dan Sample",
      subject: "Proposed ordinance establishing a municipal senior citizens center",
      date_received: "2026-10-20T09:00:00+08:00",
      lead_committee_id: c["Health"], co_committee_ids: [c["Appropriations"]],
      required_action: "study", status_code: "STD", next_action: "Committee study with OSCA",
      responsible_user_id: ids["member.d"], target_date: daysFromToday(2), priority: "normal",
    },
    {
      ...base, type: "RES", source: "Hon. Ben Sample",
      subject: "Resolution requesting repair of the farm-to-market road in Barangay Magais II",
      date_received: "2026-11-03T11:20:00+08:00",
      lead_committee_id: c["Appropriations"], required_action: "recommend",
      status_code: "SES", next_action: "Include in the next regular session agenda",
      responsible_user_id: ids.records, target_date: daysFromToday(6), priority: "normal",
    },
    {
      ...base, type: "REQ", source: "Del Gallego Fisherfolk Association",
      subject: "Request for financial assistance for fishing gear",
      date_received: "2026-11-18T13:10:00+08:00", contact_person: "Association President",
      lead_committee_id: c["Agriculture"], required_action: "comment",
      status_code: "REF", next_action: "Awaiting comment from the Municipal Agriculture Office",
      responsible_user_id: ids["member.b"], target_date: daysFromToday(30), waiting_external: true,
    },
    {
      ...base, type: "COR", source: "Sangguniang Panlalawigan of Camarines Sur",
      subject: "Letter on review of the municipal tax ordinance",
      date_received: "2026-12-07T10:00:00+08:00", attachments_count: 0,
      completeness: { complete: false, signed: true, attachments: false, dated: true, source_identified: true, readable: true },
      missing_items: "The referenced tax ordinance copy was not attached.",
      status_code: "RTR", next_action: "Wait for the complete submission", responsible_user_id: ids.records,
    },
  ];

  const m: { id: string; ltn: string }[] = [];
  for (const matter of MATTERS) {
    const what = `Matter ${String(matter.subject)}`;
    const found = check(
      await db.from("matters").select("id, ltn").eq("subject", matter.subject as string).maybeSingle(),
      what,
    );
    const row = found ?? check(await db.from("matters").insert(matter).select("id, ltn").single(), what);
    console.log(`  ${row.ltn}${found ? " (already there)" : ""}`);
    m.push(row);
  }
  const [, , coconut, plastics, seniors, , fisherfolk] = m;

  if (await isEmpty("routings")) check(
    await db.from("routings").insert([
      { matter_id: coconut.id, routed_to_committee_id: c["Laws and Ordinances"], required_action: "review", target_date: "2026-09-30", routed_by: ids.secretary, routed_at: "2026-08-21T09:00:00+08:00", acknowledged_by: ids["member.a"], acknowledged_at: "2026-08-21T15:30:00+08:00" },
      { matter_id: coconut.id, routed_to_committee_id: c["Agriculture"], required_action: "comment", target_date: "2026-09-30", routed_by: ids.secretary, routed_at: "2026-08-21T09:00:00+08:00" },
      { matter_id: plastics.id, routed_to_committee_id: c["Environment"], required_action: "hearing", target_date: daysFromToday(10), routed_by: ids.secretary, acknowledged_by: ids["member.e"], acknowledged_at: new Date().toISOString() },
      { matter_id: seniors.id, routed_to_committee_id: c["Health"], required_action: "study", target_date: daysFromToday(2), routed_by: ids.secretary },
      { matter_id: fisherfolk.id, routed_to_committee_id: c["Agriculture"], required_action: "comment", target_date: daysFromToday(30), routed_by: ids.secretary },
    ], { defaultToNull: false }),
    "Routings",
  );

  if (await isEmpty("actions")) check(
    await db.from("actions").insert([
      { matter_id: coconut.id, description: "Prepare committee report on the coconut buyers ordinance", owner_id: ids["member.a"], deadline: "2026-09-25", priority: "high", created_by: ids.secretary },
      { matter_id: plastics.id, description: "Post notice of public hearing at the municipal hall and barangay halls", owner_id: ids.records, deadline: daysFromToday(2), priority: "normal", created_by: ids.secretary },
    ], { defaultToNull: false }),
    "Actions",
  );

  if (await isEmpty("comments")) check(
    await db.from("comments").insert({
      matter_id: coconut.id, user_id: ids["member.b"],
      body: "Agriculture will send its comments after consulting the coconut farmers' association.",
    }),
    "Comment",
  );

  if (await isEmpty("documents")) await seedPublishedOrdinances(ids, c);
  if (await isEmpty("events")) await seedHearings(ids, c, coconut, plastics);
}

async function seedPublishedOrdinances(ids: Record<Key, string>, c: Record<string, string>) {
  // Published ordinances for the public site. The PDF files are uploaded in the documents step.
  const QC = { correct_final: true, complete: true, signed_attested: true, metadata_complete: true };
  // Inserted unpublished; seedFiles() attaches the PDFs and publishes them.
  const published = { is_final: true, access_level: "public", doc_type: "ordinance", series_year: 2026, qc_checklist: QC, uploaded_by: ids.secretary };
  const litter = check(
    await db.from("documents").insert({
      ...published, doc_id: "ORD-2026-003", number: "3", title: "An Ordinance Prohibiting Littering in Public Places",
      committee_id: c["Environment"], subject_category: "environment", keywords: ["littering", "waste", "fines", "cleanliness"],
      summary: "Prohibits littering in streets, plazas, rivers and other public places, and sets fines and community service for violators.",
      date_approved: "2026-03-15", file_path: "sample/ORD-2026-003_FINAL_APPROVED.pdf", file_name: "ORD-2026-003_FINAL_APPROVED.pdf",
    }).select("id").single(),
    "Ordinance No. 3",
  );
  check(
    await db.from("documents").insert([
      {
        ...published, doc_id: "ORD-2026-007", number: "7", title: "Market Code of the Municipality of Del Gallego",
        committee_id: c["Trade and Industry"], subject_category: "market", keywords: ["market", "stalls", "vendors", "fees"],
        summary: "Rules for the public market: stall leasing, vendor permits, sanitation and market fees.",
        date_approved: "2026-06-10", file_path: "sample/ORD-2026-007_FINAL_APPROVED.pdf", file_name: "ORD-2026-007_FINAL_APPROVED.pdf",
      },
      {
        ...published, doc_id: "ORD-2026-011", number: "11", title: "An Ordinance Amending Ordinance No. 3, s. 2026 to Increase Fines for Littering",
        committee_id: c["Environment"], subject_category: "environment", keywords: ["littering", "fines", "amendment"],
        summary: "Raises the fines under the anti-littering ordinance and adds a first-offense seminar.",
        date_approved: "2026-10-20", file_path: "sample/ORD-2026-011_FINAL_APPROVED.pdf", file_name: "ORD-2026-011_FINAL_APPROVED.pdf",
        supersedes_document_id: litter.id, relation: "amends",
      },
    ], { defaultToNull: false }),
    "Ordinances No. 7 and 11",
  );
  console.log("  3 sample ordinances (No. 11 amends No. 3)");
}

async function seedHearings(
  ids: Record<Key, string>,
  c: Record<string, string>,
  coconut: { id: string },
  plastics: { id: string },
) {

  const at = (days: number, hour: number) => `${daysFromToday(days)}T${String(hour).padStart(2, "0")}:00:00+08:00`;
  const hearings = check(
    await db.from("events").insert([
      {
        type: "committee_hearing", title: "Public hearing: single-use plastics ordinance",
        starts_at: at(5, 9), ends_at: at(5, 12), venue: "SB Session Hall, Municipal Building",
        agenda: "1. Presentation of the proposed ordinance\n2. Comments from business owners and the MENRO\n3. Open forum",
        committee_id: c["Environment"], created_by: ids.secretary,
      },
      {
        type: "committee_hearing", title: "Joint committee hearing: Regulation of Coconut Buyers",
        starts_at: at(9, 14), ends_at: at(9, 16), venue: "SB Session Hall, Municipal Building",
        online_link: "https://meet.example.com/sample-hearing",
        agenda: "1. Barangay Magais II presentation\n2. Comments from the Agriculture committee\n3. Recommendation",
        committee_id: c["Laws and Ordinances"], created_by: ids.secretary,
      },
    ], { defaultToNull: false }).select("id"),
    "Hearings",
  );
  const [plasticsHearing, coconutHearing] = hearings;
  check(
    await db.from("event_matters").insert([
      { event_id: plasticsHearing.id, matter_id: plastics.id },
      { event_id: coconutHearing.id, matter_id: coconut.id },
    ], { defaultToNull: false }),
    "Hearing links",
  );
  const invite = (event_id: string, user: Key, response = "pending") => ({
    event_id, user_id: ids[user], response, responded_at: response === "pending" ? null : new Date().toISOString(),
  });
  check(
    await db.from("event_invites").insert([
      invite(plasticsHearing.id, "member.e", "accepted"),
      invite(plasticsHearing.id, "member.f"),
      invite(plasticsHearing.id, "member.b", "tentative"),
      invite(plasticsHearing.id, "vicemayor"),
      { event_id: plasticsHearing.id, external_name: "Municipal Environment and Natural Resources Officer (sample)", external_email: `menro@${DOMAIN}` },
      invite(coconutHearing.id, "member.a", "accepted"),
      invite(coconutHearing.id, "member.b"),
      invite(coconutHearing.id, "member.c", "declined"),
      invite(coconutHearing.id, "member.d"),
    ], { defaultToNull: false }),
    "Invites",
  );
  console.log("  2 upcoming hearings with invites");
}

console.log("Accounts");
const ids = await upsertAccounts();
console.log("Committees");
const committees = await upsertCommittees(ids);
console.log("Registry");
await seedRegistry(ids, committees);
console.log("Files");
await seedFiles();
console.log("✔ Done");

// ---------------------------------------------------------------------------
// Sample PDF files
// ---------------------------------------------------------------------------

/** A one-page PDF that looks like an SB document and is plainly marked as a sample. */
async function samplePdf(heading: string, title: string, body: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  pdf.setSubject("Sample document for testing SB LegisFlow 360. Not an official record.");
  const page = pdf.addPage([612, 936]); // 8.5 x 13 in, the long bond paper used in LGU offices
  const regular = await pdf.embedFont(StandardFonts.TimesRoman);
  const bold = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const { width } = page.getSize();
  const center = (text: string, y: number, size: number, font = regular) =>
    page.drawText(text, { x: (width - font.widthOfTextAtSize(text, size)) / 2, y, size, font });

  center("Republic of the Philippines", 870, 11);
  center("Province of Camarines Sur", 855, 11);
  center("MUNICIPALITY OF DEL GALLEGO", 840, 12, bold);
  center("OFFICE OF THE SANGGUNIANG BAYAN", 822, 12, bold);
  center(heading, 780, 14, bold);

  let y = 745;
  for (const line of wrap(title.toUpperCase(), bold, 12, width - 144)) {
    center(line, y, 12, bold);
    y -= 17;
  }
  y -= 18;
  for (const line of wrap(body, regular, 12, width - 144)) {
    page.drawText(line, { x: 72, y, size: 12, font: regular });
    y -= 17;
  }
  page.drawText("SAMPLE", {
    x: 120, y: 300, size: 120, font: bold, rotate: degrees(35), color: rgb(0.85, 0.85, 0.85), opacity: 0.6,
  });
  center("Sample document for testing SB LegisFlow 360. Not an official record.", 60, 9);
  return pdf.save();

  function wrap(text: string, font: typeof regular, size: number, max: number): string[] {
    const lines: string[] = [];
    let line = "";
    for (const word of text.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) > max && line) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  }
}

async function put(bucket: string, path: string, bytes: Uint8Array) {
  check(
    await db.storage.from(bucket).upload(path, bytes, { contentType: "application/pdf", upsert: true }),
    `Upload ${bucket}/${path}`,
  );
}

async function seedFiles() {
  // Sample ordinances: an internal original plus the public copy, then publish.
  const PUBLISHED_ON: Record<string, string> = {
    "ORD-2026-003": "2026-03-20T10:00:00+08:00",
    "ORD-2026-007": "2026-06-15T10:00:00+08:00",
    "ORD-2026-011": "2026-10-26T10:00:00+08:00",
  };
  const { data: secretary } = await db.from("users").select("id").eq("email", `secretary@${DOMAIN}`).single();
  const { data: legacy } = await db
    .from("documents")
    .select("id, doc_id, title, number, series_year, summary, published_at, published_by")
    .is("matter_id", null)
    .in("doc_id", Object.keys(PUBLISHED_ON))
    .is("public_file_path", null);
  for (const d of legacy ?? []) {
    const fileName = `${d.doc_id}_FINAL_APPROVED.pdf`;
    const internal = `legacy/${fileName}`;
    const publicPath = `${d.series_year}/${d.doc_id}-${String(d.id).slice(0, 8)}.pdf`;
    const bytes = await samplePdf(`ORDINANCE NO. ${d.number}, Series of ${d.series_year}`, d.title, d.summary ?? "");
    await put("internal-docs", internal, bytes);
    await put("public-docs", publicPath, bytes);
    // A published file is locked, so take it down first if an older seed published it.
    if (d.published_at) {
      check(await db.from("documents").update({ published_at: null, published_by: null }).eq("id", d.id), `Unlock ${d.doc_id}`);
    }
    check(
      await db.from("documents").update({
        file_path: internal, file_name: fileName, public_file_path: publicPath,
        published_at: d.published_at ?? PUBLISHED_ON[d.doc_id], published_by: d.published_by ?? secretary?.id,
      }).eq("id", d.id),
      `Publish ${d.doc_id}`,
    );
    console.log(`  ${d.doc_id}: internal original and public copy, published`);
  }

  // Two draft versions for the single-use plastics ordinance.
  const { data: plastics } = await db
    .from("matters").select("id, ltn, subject, summary").eq("subject", "Proposed ordinance regulating single-use plastics").maybeSingle();
  if (!plastics) return;
  if (!(await isEmptyFor("documents", "matter_id", plastics.id))) return;
  for (const version of [1, 2]) {
    const fileName = `${plastics.ltn}_DRAFT_v${String(version).padStart(2, "0")}.pdf`;
    const path = `${plastics.id}/${fileName}`;
    await put("internal-docs", path, await samplePdf(`PROPOSED ORDINANCE · DRAFT ${version}`, plastics.subject, plastics.summary ?? ""));
    check(
      await db.from("documents").insert({
        matter_id: plastics.id, title: plastics.subject, doc_type: "ordinance", version, is_final: false,
        access_level: "internal", file_path: path, file_name: fileName, uploaded_by: secretary?.id,
      }),
      `Draft ${fileName}`,
    );
    console.log(`  ${fileName}`);
  }
}

async function isEmptyFor(table: string, column: string, value: string): Promise<boolean> {
  const { count, error } = await db.from(table).select("*", { count: "exact", head: true }).eq(column, value);
  if (error) fail(`Count ${table}: ${error.message}`);
  if (count) console.log(`  ${table} for this matter: already has ${count}, skipped`);
  return !count;
}
