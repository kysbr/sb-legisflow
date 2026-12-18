import assert from "node:assert/strict";
import { before, describe, test } from "node:test";
import { TestDb, anon, serviceRole, user } from "./harness.ts";

let db: TestDb;
const ids: Record<string, string> = {};
let lawsCommittee: string;
let agriCommittee: string;

const QC_OK = {
  correct_final: true,
  complete: true,
  signed_attested: true,
  metadata_complete: true,
};

async function registerMatter(by: string, fields: Record<string, unknown>) {
  const cols = Object.keys(fields);
  const [row] = await db.as<{ id: string; ltn: string }>(
    user(by),
    `insert into public.matters (${cols.join(", ")})
     values (${cols.map((_, i) => `$${i + 1}`).join(", ")})
     returning id, ltn`,
    Object.values(fields),
  );
  return row;
}

before(async () => {
  db = await TestDb.create();
  ids.admin = await db.createUser("Secretary", "admin");
  ids.staff = await db.createUser("Staff", "staff");
  ids.vm = await db.createUser("Vice Mayor", "presiding_officer");
  ids.chair = await db.createUser("Chair Laws", "member");
  ids.member = await db.createUser("Member Agri", "member");
  ids.outsider = await db.createUser("Member Other", "member");
  ids.inactive = await db.createUser("Former Member", "member");
  await db.as("postgres", `update public.users set active = false where id = $1`, [ids.inactive]);

  [{ id: lawsCommittee }] = await db.as<{ id: string }>(
    user(ids.admin),
    `insert into public.committees (name, chair_id) values ('Laws and Ordinances', $1) returning id`,
    [ids.chair],
  );
  [{ id: agriCommittee }] = await db.as<{ id: string }>(
    user(ids.admin),
    `insert into public.committees (name) values ('Agriculture') returning id`,
  );
  await db.as(
    user(ids.admin),
    `insert into public.committee_members (committee_id, user_id, member_role)
     values ($1, $2, 'chair'), ($3, $4, 'member')`,
    [lawsCommittee, ids.chair, agriCommittee, ids.member],
  );
  await db.as(user(ids.admin), `insert into public.barangays (code, name) values ('MAG2', 'Magais II'), ('TST1', 'Test Barangay')`);
});

describe("accounts", () => {
  test("a new Auth account gets a users row with the role from app_metadata", async () => {
    const rows = await db.as<{ role: string; name: string }>(
      "postgres",
      `select role, name from public.users where id = $1`,
      [ids.staff],
    );
    assert.deepEqual(rows, [{ role: "staff", name: "Staff" }]);
  });

  test("a member cannot promote themselves", async () => {
    const rows = await db.as(
      user(ids.member),
      `update public.users set role = 'admin' where id = $1 returning id`,
      [ids.member],
    );
    assert.equal(rows.length, 0);
  });
});

describe("Legislative Tracking Number", () => {
  test("is generated per year and per type, ignoring anything typed", async () => {
    const a = await registerMatter(ids.staff, {
      ltn: "LTN-TYPED-BY-HAND",
      type: "ORD",
      subject: "First ordinance",
      source: "SB Member",
      date_received: "2026-03-01T09:00:00+08:00",
    });
    const b = await registerMatter(ids.staff, {
      type: "ORD",
      subject: "Second ordinance",
      source: "SB Member",
      date_received: "2026-03-02T09:00:00+08:00",
    });
    const c = await registerMatter(ids.staff, {
      type: "RES",
      subject: "A resolution",
      source: "Mayor's Office",
      origin_barangay_code: "MAG2",
      date_received: "2026-03-02T09:00:00+08:00",
    });
    assert.equal(a.ltn, "LTN-2026-ORD-001");
    assert.equal(b.ltn, "LTN-2026-ORD-002");
    assert.equal(c.ltn, "LTN-2026-RES-001", "origin is only used for barangay ordinances");
  });

  test("includes the origin barangay and counts each barangay separately", async () => {
    const bo = (origin: string) =>
      registerMatter(ids.staff, {
        type: "BO",
        subject: "Barangay ordinance for review",
        source: `Barangay ${origin}`,
        origin_barangay_code: origin,
        date_received: "2026-05-04T10:00:00+08:00",
      });
    assert.equal((await bo("MAG2")).ltn, "LTN-2026-BO-MAG2-001");
    assert.equal((await bo("MAG2")).ltn, "LTN-2026-BO-MAG2-002");
    assert.equal((await bo("TST1")).ltn, "LTN-2026-BO-TST1-001");
    assert.equal((await bo("MAG2")).ltn, "LTN-2026-BO-MAG2-003");
  });

  test("refuses a barangay ordinance without an origin", async () => {
    await assert.rejects(
      registerMatter(ids.staff, { type: "BO", subject: "x", source: "y" }),
      /needs an origin barangay/,
    );
  });

  test("uses the Manila date to pick the year and restarts each year", async () => {
    const m = await registerMatter(ids.staff, {
      type: "ORD",
      subject: "Received on New Year's Day in Manila",
      source: "SB Member",
      date_received: "2026-12-31T17:30:00Z",
    });
    assert.equal(m.ltn, "LTN-2027-ORD-001");
  });

  test("cannot be changed afterwards", async () => {
    const m = await registerMatter(ids.admin, { type: "COR", subject: "Letter", source: "DILG" });
    await assert.rejects(
      db.as(user(ids.admin), `update public.matters set ltn = 'LTN-X' where id = $1`, [m.id]),
      /cannot be changed/,
    );
    await assert.rejects(
      db.as(user(ids.admin), `update public.matters set type = 'REQ' where id = $1`, [m.id]),
      /cannot be changed/,
    );
  });

  test("members cannot register matters", async () => {
    await assert.rejects(
      registerMatter(ids.member, { type: "ORD", subject: "x", source: "y" }),
      /row-level security/,
    );
  });
});

describe("status changes", () => {
  test("write the status history with the note, and the audit log", async () => {
    const m = await registerMatter(ids.admin, {
      type: "ORD",
      subject: "Status test",
      source: "SB Member",
      responsible_user_id: ids.staff,
    });
    await db.as(user(ids.staff), `select public.change_matter_status($1, 'REF', 'Referred to Laws')`, [m.id]);

    const history = await db.as<{ from_code: string | null; to_code: string; note: string | null; changed_by: string | null }>(
      user(ids.member),
      `select from_code, to_code, note, changed_by from public.status_history where matter_id = $1 order by id`,
      [m.id],
    );
    assert.deepEqual(history, [
      { from_code: null, to_code: "REC", note: null, changed_by: ids.admin },
      { from_code: "REC", to_code: "REF", note: "Referred to Laws", changed_by: ids.staff },
    ]);

    const audit = await db.as<{ action: string; user_id: string }>(
      user(ids.admin),
      `select action, user_id from public.audit_log where entity = 'matters' and entity_id = $1 order by id`,
      [m.id],
    );
    assert.deepEqual(audit.map((a) => a.action), ["insert", "status_change"]);
    assert.equal(audit[1].user_id, ids.staff);
  });

  test("are refused for members and for staff on matters not assigned to them", async () => {
    const m = await registerMatter(ids.admin, { type: "ORD", subject: "Not yours", source: "x" });
    await assert.rejects(
      db.as(user(ids.member), `select public.change_matter_status($1, 'APP')`, [m.id]),
      /may not change its status/,
    );
    await assert.rejects(
      db.as(user(ids.staff), `select public.change_matter_status($1, 'APP')`, [m.id]),
      /may not change its status/,
    );
  });

  test("history cannot be edited or deleted, even by the database owner", async () => {
    await assert.rejects(db.as("postgres", `update public.status_history set note = 'edited'`), /permanent record/);
    await assert.rejects(db.as("postgres", `delete from public.status_history`), /permanent record/);
  });
});

describe("matter access", () => {
  let restricted: string;
  before(async () => {
    ({ id: restricted } = await registerMatter(ids.admin, {
      type: "COM",
      subject: "Confidential administrative case",
      source: "Office of the Mayor",
      access_level: "restricted",
    }));
  });

  const canSee = async (who: ReturnType<typeof user> | typeof anon, id: string) =>
    (await db.as(who, `select id from public.matters where id = $1`, [id])).length === 1;

  test("restricted matters are hidden from members, staff and the Vice Mayor", async () => {
    assert.equal(await canSee(user(ids.admin), restricted), true);
    assert.equal(await canSee(user(ids.member), restricted), false);
    assert.equal(await canSee(user(ids.staff), restricted), false);
    assert.equal(await canSee(user(ids.vm), restricted), false);
  });

  test("a named user can see a restricted matter", async () => {
    await db.as(
      user(ids.admin),
      `insert into public.access_grants (user_id, matter_id) values ($1, $2)`,
      [ids.member, restricted],
    );
    assert.equal(await canSee(user(ids.member), restricted), true);
    assert.equal(await canSee(user(ids.outsider), restricted), false);
  });

  test("internal matters are visible to active users only, never to the public", async () => {
    const m = await registerMatter(ids.staff, { type: "ORD", subject: "Internal", source: "x" });
    assert.equal(await canSee(user(ids.member), m.id), true);
    assert.equal(await canSee(user(ids.inactive), m.id), false);
    await assert.rejects(canSee(anon, m.id), /permission denied for table matters/);
  });
});

describe("documents and publishing", () => {
  let matterId: string;
  let draftId: string;
  let finalId: string;

  before(async () => {
    ({ id: matterId } = await registerMatter(ids.admin, { type: "ORD", subject: "Anti-littering", source: "SB" }));
    [{ id: draftId }] = await db.as<{ id: string }>(
      user(ids.staff),
      `insert into public.documents (matter_id, title, doc_type, version, access_level, file_path)
       values ($1, 'Anti-littering draft', 'ordinance', 1, 'public', 'internal-docs/x_DRAFT_v01.pdf') returning id`,
      [matterId],
    );
    [{ id: finalId }] = await db.as<{ id: string }>(
      user(ids.staff),
      `insert into public.documents (matter_id, title, doc_type, is_final, access_level, file_path,
         number, series_year, subject_category, keywords, summary, date_approved)
       values ($1, 'Anti-Littering Ordinance', 'ordinance', true, 'public', 'public-docs/x_FINAL_APPROVED.pdf',
         '12', 2026, 'environment', '{litter,waste}', 'Prohibits littering in public places', '2026-03-15') returning id`,
      [matterId],
    );
  });

  const publish = (by: string, id: string, qc: object = QC_OK) =>
    db.as(
      user(by),
      `update public.documents set published_at = now(), qc_checklist = $2, public_file_path = 'ord-12/' || $1 || '.pdf' where id = $1`,
      [id, qc],
    );

  test("staff cannot publish", async () => {
    await assert.rejects(publish(ids.staff, finalId), /Only the SB Secretary/);
  });

  test("the admin cannot publish without every QC item ticked", async () => {
    await assert.rejects(publish(ids.admin, finalId, { ...QC_OK, signed_attested: false }), /quality-check/);
  });

  test("a draft cannot be published", async () => {
    await assert.rejects(publish(ids.admin, draftId), /final file/);
  });

  test("the public sees nothing until the admin publishes, then only the final", async () => {
    const visible = () => db.as<{ id: string }>(anon, `select id from public.public_documents`);
    assert.deepEqual(await visible(), []);

    await publish(ids.admin, finalId);
    assert.deepEqual((await visible()).map((d) => d.id), [finalId]);

    const [doc] = await db.as<{ published_by: string }>(user(ids.admin), `select published_by from public.documents where id = $1`, [finalId]);
    assert.equal(doc.published_by, ids.admin);
  });

  test("full-text search finds published documents by keyword", async () => {
    const rows = await db.as<{ id: string }>(
      anon,
      `select id from public.public_documents where search @@ websearch_to_tsquery('simple', 'waste')`,
    );
    assert.deepEqual(rows.map((r) => r.id), [finalId]);
  });

  test("a published file is locked", async () => {
    await assert.rejects(
      db.as(user(ids.admin), `update public.documents set file_path = 'other.pdf' where id = $1`, [finalId]),
      /locked/,
    );
  });

  test("publishing is written to the audit log", async () => {
    const rows = await db.as<{ action: string }>(
      user(ids.admin),
      `select action from public.audit_log where entity = 'documents' and entity_id = $1 order by id`,
      [finalId],
    );
    assert.deepEqual(rows.map((r) => r.action), ["upload", "publish"]);
  });
});

describe("audit log", () => {
  test("cannot be changed or deleted, even by the database owner", async () => {
    await assert.rejects(db.as("postgres", `update public.audit_log set action = 'x'`), /permanent record/);
    await assert.rejects(db.as("postgres", `delete from public.audit_log`), /permanent record/);
    await assert.rejects(db.as("postgres", `truncate public.audit_log`), /permanent record/);
  });

  test("is readable only by the admin and writable by nobody through the API", async () => {
    assert.equal((await db.as(user(ids.member), `select id from public.audit_log`)).length, 0);
    assert.ok((await db.as(user(ids.admin), `select id from public.audit_log`)).length > 0);
    await assert.rejects(
      db.as(user(ids.admin), `insert into public.audit_log (action, entity) values ('fake', 'x')`),
      /permission denied/,
    );
    await assert.rejects(
      db.as(user(ids.admin), `select public.write_audit('fake', 'x', null)`),
      /permission denied/,
    );
  });

  test("records sign-ins", async () => {
    await db.as(user(ids.member), `select public.record_sign_in()`);
    const rows = await db.as(
      user(ids.admin),
      `select id from public.audit_log where action = 'sign_in' and user_id = $1`,
      [ids.member],
    );
    assert.equal(rows.length, 1);
  });
});

describe("routing acknowledgment", () => {
  let routingId: string;
  let matterId: string;

  before(async () => {
    ({ id: matterId } = await registerMatter(ids.admin, {
      type: "BO",
      subject: "Routing test",
      source: "Barangay",
      origin_barangay_code: "MAG2",
      status_code: "REF",
    }));
    [{ id: routingId }] = await db.as<{ id: string }>(
      user(ids.staff),
      `insert into public.routings (matter_id, routed_to_committee_id, required_action, target_date)
       values ($1, $2, 'review', '2027-01-15') returning id`,
      [matterId, lawsCommittee],
    );
  });

  test("someone outside the committee cannot acknowledge", async () => {
    await assert.rejects(
      db.as(user(ids.outsider), `select public.acknowledge_routing($1)`, [routingId]),
      /not sent to you/,
    );
  });

  test("a committee member acknowledges with name and time; the status is unchanged", async () => {
    await db.as(user(ids.chair), `select public.acknowledge_routing($1)`, [routingId]);
    const [r] = await db.as<{ acknowledged_by: string; acknowledged_at: string | null }>(
      user(ids.admin),
      `select acknowledged_by, acknowledged_at from public.routings where id = $1`,
      [routingId],
    );
    assert.equal(r.acknowledged_by, ids.chair);
    assert.ok(r.acknowledged_at);
    const [m] = await db.as<{ status_code: string }>(
      user(ids.admin),
      `select status_code from public.matters where id = $1`,
      [matterId],
    );
    assert.equal(m.status_code, "REF");
  });

  test("members cannot edit routings directly", async () => {
    const rows = await db.as(
      user(ids.chair),
      `update public.routings set target_date = '2030-01-01' where id = $1 returning id`,
      [routingId],
    );
    assert.equal(rows.length, 0);
  });
});

describe("events and invites", () => {
  let inviteId: string;
  before(async () => {
    const [{ id: eventId }] = await db.as<{ id: string }>(
      user(ids.staff),
      `insert into public.events (type, title, starts_at) values ('committee_hearing', 'Hearing', now() + interval '3 days') returning id`,
    );
    [{ id: inviteId }] = await db.as<{ id: string }>(
      user(ids.staff),
      `insert into public.event_invites (event_id, user_id) values ($1, $2) returning id`,
      [eventId, ids.member],
    );
    await db.as(
      user(ids.staff),
      `insert into public.event_invites (event_id, external_name, external_email) values ($1, 'Resource Person', 'rp@example.test')`,
      [eventId],
    );
  });

  test("only the invitee can answer their invite", async () => {
    await assert.rejects(
      db.as(user(ids.outsider), `select public.respond_to_invite($1, 'accepted')`, [inviteId]),
      /not sent to you/,
    );
    const [r] = await db.as<{ response: string }>(
      user(ids.member),
      `select (public.respond_to_invite($1, 'accepted')).response`,
      [inviteId],
    );
    assert.equal(r.response, "accepted");
  });

  test("members see only their own invite, not external invitees' emails", async () => {
    const rows = await db.as<{ external_email: string | null }>(user(ids.member), `select external_email from public.event_invites`);
    assert.deepEqual(rows, [{ external_email: null }]);
  });
});

describe("hearing record", () => {
  let pastEvent: string;
  let futureEvent: string;
  let memberInvite: string;
  let guestInvite: string;
  let otherEventInvite: string;
  before(async () => {
    [{ id: pastEvent }] = await db.as<{ id: string }>(
      user(ids.staff),
      `insert into public.events (type, title, starts_at) values ('committee_hearing', 'Held hearing', now() - interval '2 hours') returning id`,
    );
    [{ id: futureEvent }] = await db.as<{ id: string }>(
      user(ids.staff),
      `insert into public.events (type, title, starts_at) values ('committee_hearing', 'Later hearing', now() + interval '2 days') returning id`,
    );
    [{ id: memberInvite }] = await db.as<{ id: string }>(
      user(ids.staff),
      `insert into public.event_invites (event_id, user_id) values ($1, $2) returning id`,
      [pastEvent, ids.member],
    );
    await db.as(user(ids.staff), `insert into public.event_invites (event_id, user_id) values ($1, $2)`, [pastEvent, ids.chair]);
    [{ id: guestInvite }] = await db.as<{ id: string }>(
      user(ids.staff),
      `insert into public.event_invites (event_id, external_name, external_email) values ($1, 'Farmers Association', 'fa@example.test') returning id`,
      [pastEvent],
    );
    [{ id: otherEventInvite }] = await db.as<{ id: string }>(
      user(ids.staff),
      `insert into public.event_invites (event_id, user_id) values ($1, $2) returning id`,
      [futureEvent, ids.member],
    );
  });

  const record = (by: string, p: Record<string, unknown>) =>
    db.as<{ status: string; recommendation: string | null; others_present: string | null }>(
      user(by),
      `select status, recommendation, others_present from public.save_hearing_record($1)`,
      [JSON.stringify(p)],
    );

  test("members cannot record a hearing", async () => {
    await assert.rejects(record(ids.member, { event_id: pastEvent, present_ids: [] }), /Only the SB Secretary/);
  });

  test("cannot be recorded before the event starts", async () => {
    await assert.rejects(record(ids.staff, { event_id: futureEvent, present_ids: [] }), /has not started/);
  });

  test("refuses an invite from another event", async () => {
    await assert.rejects(
      record(ids.staff, { event_id: pastEvent, present_ids: [otherEventInvite] }),
      /not on this event's invite list/,
    );
  });

  test("marks who was present, saves the recommendation and marks the event held", async () => {
    const [e] = await record(ids.staff, {
      event_id: pastEvent,
      present_ids: [memberInvite, guestInvite],
      others_present: "  Two barangay officials  ",
      recommendation: "Approve with amendments",
    });
    assert.deepEqual(e, { status: "done", recommendation: "Approve with amendments", others_present: "Two barangay officials" });
    const rows = await db.as<{ user_id: string | null; attended: boolean }>(
      "postgres",
      `select user_id, attended from public.event_invites where event_id = $1 order by external_name nulls first, user_id`,
      [pastEvent],
    );
    const byUser = Object.fromEntries(rows.map((r) => [r.user_id ?? "guest", r.attended]));
    assert.deepEqual(byUser, { [ids.member]: true, [ids.chair]: false, guest: true });
  });

  test("can be corrected after the event is held", async () => {
    const [e] = await record(ids.admin, { event_id: pastEvent, present_ids: [memberInvite], recommendation: "" });
    assert.equal(e.recommendation, null);
    const [g] = await db.as<{ attended: boolean }>("postgres", `select attended from public.event_invites where id = $1`, [guestInvite]);
    assert.equal(g.attended, false);
  });

  test("members see who was present by name, without guests' emails", async () => {
    await record(ids.staff, { event_id: pastEvent, present_ids: [memberInvite, guestInvite] });
    const rows = await db.as<{ name: string; is_guest: boolean }>(
      user(ids.outsider),
      `select name, is_guest from public.hearing_attendance($1)`,
      [pastEvent],
    );
    assert.deepEqual(rows, [
      { name: "Member Agri", is_guest: false },
      { name: "Farmers Association", is_guest: true },
    ]);
  });

  test("a cancelled event cannot be recorded", async () => {
    await db.as(user(ids.staff), `update public.events set status = 'cancelled' where id = $1`, [futureEvent]);
    await assert.rejects(record(ids.staff, { event_id: futureEvent, present_ids: [] }), /cancelled/);
  });
});

describe("actions", () => {
  test("get an ACT number from the database", async () => {
    const m = await registerMatter(ids.admin, { type: "ORD", subject: "With action", source: "x" });
    const [a] = await db.as<{ act_no: string }>(
      user(ids.staff),
      `insert into public.actions (act_no, matter_id, description, deadline)
       values ('typed', $1, 'Prepare committee report', '2027-01-10') returning act_no`,
      [m.id],
    );
    assert.match(a.act_no, /^ACT-\d{4}-0001$/);
  });
});

describe("comments", () => {
  test("members comment as themselves only", async () => {
    const m = await registerMatter(ids.admin, { type: "ORD", subject: "Discuss", source: "x" });
    await db.as(user(ids.member), `insert into public.comments (matter_id, user_id, body) values ($1, $2, 'Noted')`, [m.id, ids.member]);
    await assert.rejects(
      db.as(user(ids.member), `insert into public.comments (matter_id, user_id, body) values ($1, $2, 'Forged')`, [m.id, ids.chair]),
      /row-level security/,
    );
  });
});

describe("traffic-light flags", () => {
  test("follow the target date, external waits and finished statuses", async () => {
    const cases: [string, number | null, boolean, string | null][] = [
      ["REV", -1, false, "red"],
      ["REV", -1, true, "red"],
      ["REV", 0, false, "orange"],
      ["REV", 3, false, "orange"],
      ["REV", 5, false, "yellow"],
      ["REV", 7, false, "yellow"],
      ["REV", 20, true, "black"],
      ["REV", null, true, "black"],
      ["REV", 20, false, "green"],
      ["REV", null, false, "green"],
      ["CLS", -10, false, null],
      ["REL", -10, false, null],
    ];
    for (const [status, days, waiting, expected] of cases) {
      const [r] = await db.as<{ flag: string | null }>(
        "postgres",
        `select public.matter_flag($1::public.status_code,
           case when $2::int is null then null else public.manila_today() + $2::int end, $3) as flag`,
        [status, days, waiting],
      );
      assert.equal(r.flag, expected, `${status}, ${days} days, waiting=${waiting}`);
    }
  });

  test("the view respects matter access", async () => {
    const rows = await db.as(anon, `select * from public.matter_flags`).catch((e: Error) => e);
    assert.ok(rows instanceof Error && /permission denied/.test(rows.message));
  });
});

describe("service role (server-side scripts)", () => {
  test("can read every table and register a matter", async () => {
    for (const t of [
      "users", "committees", "committee_members", "matters", "status_history", "routings",
      "documents", "actions", "events", "event_invites", "comments", "notifications",
      "audit_log", "matter_flags", "subject_categories", "barangays", "matter_types",
    ]) {
      await db.as(serviceRole, `select 1 from public.${t} limit 1`);
    }
    const [m] = await db.as<{ ltn: string; created_by: string | null }>(
      serviceRole,
      `insert into public.matters (type, subject, source) values ('REQ', 'Seeded', 'Script') returning ltn, created_by`,
    );
    assert.match(m.ltn, /^LTN-\d{4}-REQ-001$/);
    assert.equal(m.created_by, null);
  });
});

describe("register_matter (New Matter wizard)", () => {
  const complete = {
    complete: true, signed: true, attachments: true, dated: true, source_identified: true, readable: true,
  };
  const register = (by: string, p: Record<string, unknown>) =>
    db.as<{ m: { id: string; ltn: string; status_code: string } }>(
      user(by),
      `select to_jsonb(public.register_matter($1::jsonb)) as m`,
      [JSON.stringify(p)],
    ).then((rows) => rows[0].m);

  test("a complete matter gets its LTN, routing slips, Referred status and notices", async () => {
    const m = await register(ids.staff, {
      type: "BO", origin_barangay_code: "MAG2", subject: "Wizard test", source: "Barangay Magais II",
      completeness: complete, lead_committee_id: lawsCommittee, co_committee_ids: [agriCommittee, lawsCommittee],
      required_action: "review", target_date: "2027-02-01", responsible_user_id: ids.chair,
    });
    assert.match(m.ltn, /^LTN-\d{4}-BO-MAG2-\d{3}$/);
    assert.equal(m.status_code, "REF");

    const routings = await db.as<{ routed_to_committee_id: string; routed_by: string }>(
      user(ids.admin), `select routed_to_committee_id, routed_by from public.routings where matter_id = $1`, [m.id],
    );
    assert.deepEqual(
      routings.map((r) => r.routed_to_committee_id).sort(),
      [lawsCommittee, agriCommittee].sort(),
      "lead plus co-referral, with the lead not repeated",
    );
    assert.ok(routings.every((r) => r.routed_by === ids.staff));

    const history = await db.as<{ to_code: string; note: string | null }>(
      user(ids.admin), `select to_code, note from public.status_history where matter_id = $1 order by id`, [m.id],
    );
    assert.deepEqual(history.map((h) => h.to_code), ["REC", "REF"]);
    assert.match(history[1].note ?? "", /Routed to Agriculture, Laws and Ordinances/);

    const notices = await db.as<{ user_id: string }>(
      "postgres", `select user_id from public.notifications where matter_id = $1 and type = 'new_referral'`, [m.id],
    );
    assert.deepEqual(notices.map((n) => n.user_id).sort(), [ids.chair, ids.member].sort());
    const mine = await db.as(user(ids.member), `select id from public.notifications where matter_id = $1`, [m.id]);
    assert.equal(mine.length, 1, "a member sees only their own notice");
  });

  test("an incomplete matter is Returned for Completion with the missing items, and not routed", async () => {
    const m = await register(ids.admin, {
      type: "COR", subject: "Incomplete letter", source: "DILG",
      completeness: { ...complete, signed: false }, missing_items: "Unsigned cover letter",
      lead_committee_id: lawsCommittee,
    });
    assert.equal(m.status_code, "RTR");
    const routings = await db.as(user(ids.admin), `select id from public.routings where matter_id = $1`, [m.id]);
    assert.equal(routings.length, 0);
    const [h] = await db.as<{ note: string }>(
      user(ids.admin), `select note from public.status_history where matter_id = $1 and to_code = 'RTR'`, [m.id],
    );
    assert.equal(h.note, "Returned for completion. Missing: Unsigned cover letter");
  });

  test("an incomplete matter needs a note of what is missing", async () => {
    await assert.rejects(
      register(ids.admin, { type: "COR", subject: "x", source: "y", completeness: {} }),
      /Note what is missing/,
    );
  });

  test("a complete matter with no committee stays Received", async () => {
    const m = await register(ids.admin, { type: "REQ", subject: "Walk-in request", source: "Resident", completeness: complete });
    assert.equal(m.status_code, "REC");
  });

  test("members cannot register, and a failed registration saves nothing", async () => {
    await assert.rejects(
      register(ids.member, { type: "ORD", subject: "x", source: "y", completeness: complete }),
      /Only the SB Secretary/,
    );
    const before = await db.as<{ n: number }>("postgres", `select count(*)::int as n from public.matters`);
    await assert.rejects(
      register(ids.admin, { type: "BO", subject: "No origin", source: "y", completeness: complete, lead_committee_id: lawsCommittee }),
      /needs an origin barangay/,
    );
    const after = await db.as<{ n: number }>("postgres", `select count(*)::int as n from public.matters`);
    assert.equal(after[0].n, before[0].n);
  });
});

describe("file storage", () => {
  let matterId: string;
  let restrictedMatter: string;
  const put = (who: ReturnType<typeof user>, bucket: string, name: string) =>
    db.as(who, `insert into storage.objects (bucket_id, name) values ($1, $2) returning id`, [bucket, name]);
  const canRead = async (who: ReturnType<typeof user> | typeof anon, name: string) =>
    (await db.as(who, `select id from storage.objects where bucket_id = 'internal-docs' and name = $1`, [name])).length === 1;

  before(async () => {
    ({ id: matterId } = await registerMatter(ids.admin, { type: "ORD", subject: "Storage test", source: "x" }));
    ({ id: restrictedMatter } = await registerMatter(ids.admin, {
      type: "COM", subject: "Restricted storage test", source: "x", access_level: "restricted",
    }));
  });

  test("the two buckets exist, and only public-docs is public", async () => {
    const rows = await db.as<{ id: string; public: boolean }>("postgres", `select id, public from storage.buckets order by id`);
    assert.deepEqual(rows, [{ id: "internal-docs", public: false }, { id: "public-docs", public: true }]);
  });

  test("staff upload into a matter's folder; members cannot upload", async () => {
    await put(user(ids.staff), "internal-docs", `${matterId}/LTN_DRAFT_v01.pdf`);
    await assert.rejects(put(user(ids.member), "internal-docs", `${matterId}/x.pdf`), /row-level security/);
    await assert.rejects(put(user(ids.staff), "internal-docs", `not-a-matter/x.pdf`), /uuid|row-level security/);
  });

  test("a file is readable only by people who may read its document", async () => {
    const internal = `${matterId}/LTN_DRAFT_v01.pdf`;
    const secret = `${restrictedMatter}/LTN_DRAFT_v01.pdf`;
    await put(user(ids.admin), "internal-docs", secret);
    await db.as(user(ids.admin),
      `insert into public.documents (matter_id, title, doc_type, file_path, access_level) values
       ($1, 'Draft', 'ordinance', $2, 'internal'), ($3, 'Secret', 'other', $4, 'restricted')`,
      [matterId, internal, restrictedMatter, secret]);

    assert.equal(await canRead(user(ids.member), internal), true);
    assert.equal(await canRead(user(ids.member), secret), false);
    assert.equal(await canRead(user(ids.staff), secret), false);
    assert.equal(await canRead(user(ids.admin), secret), true);
    assert.equal(await canRead(anon, internal), false);
  });

  test("only the SB Secretary writes to public-docs", async () => {
    await assert.rejects(put(user(ids.staff), "public-docs", "x.pdf"), /row-level security/);
    await assert.rejects(put(user(ids.member), "public-docs", "x.pdf"), /row-level security/);
    await put(user(ids.admin), "public-docs", "ord-1/x.pdf");
  });
});

describe("publishing rules", () => {
  let docId: string;
  before(async () => {
    const m = await registerMatter(ids.admin, { type: "RES", subject: "Publish rules", source: "x" });
    [{ id: docId }] = await db.as<{ id: string }>(user(ids.admin),
      `insert into public.documents (matter_id, title, doc_type, is_final, access_level, file_path, number, series_year)
       values ($1, 'Resolution', 'resolution', true, 'public', 'f.pdf', '5', 2026) returning id`, [m.id]);
  });
  const QC = JSON.stringify({ correct_final: true, complete: true, signed_attested: true, metadata_complete: true });

  test("needs the public copy and the date approved", async () => {
    await assert.rejects(
      db.as(user(ids.admin), `update public.documents set published_at = now(), qc_checklist = $2, date_approved = '2026-05-01' where id = $1`, [docId, QC]),
      /public bucket/,
    );
    await assert.rejects(
      db.as(user(ids.admin), `update public.documents set published_at = now(), qc_checklist = $2, public_file_path = 'r5.pdf' where id = $1`, [docId, QC]),
      /date approved/,
    );
  });

  test("staff cannot point a document at a public copy", async () => {
    await assert.rejects(
      db.as(user(ids.staff), `update public.documents set public_file_path = 'r5.pdf' where id = $1`, [docId]),
      /Only the SB Secretary/,
    );
  });

  test("publishes with everything in place, then locks the public copy; unpublishing clears it", async () => {
    await db.as(user(ids.admin),
      `update public.documents set published_at = now(), qc_checklist = $2, public_file_path = 'r5.pdf', date_approved = '2026-05-01' where id = $1`,
      [docId, QC]);
    await assert.rejects(
      db.as(user(ids.admin), `update public.documents set public_file_path = 'other.pdf' where id = $1`, [docId]),
      /locked/,
    );
    await db.as(user(ids.admin), `update public.documents set published_at = null, published_by = null, public_file_path = null where id = $1`, [docId]);
    const rows = await db.as(anon, `select id from public.public_documents where id = $1`, [docId]);
    assert.deepEqual(rows, []);
  });
});

describe("public portal", () => {
  let ordId: string;
  let amendId: string;
  let resId: string;
  const QC = JSON.stringify({ correct_final: true, complete: true, signed_attested: true, metadata_complete: true });

  async function published(fields: Record<string, unknown>) {
    const base = {
      title: "Untitled", doc_type: "ordinance", is_final: true, access_level: "public", file_path: "f.pdf",
      number: "1", series_year: 2025, date_approved: "2025-01-10", ...fields,
    };
    const cols = Object.keys(base);
    const [{ id }] = await db.as<{ id: string }>(user(ids.admin),
      `insert into public.documents (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")}) returning id`,
      Object.values(base));
    await db.as(user(ids.admin),
      `update public.documents set published_at = now(), qc_checklist = $2, public_file_path = $3 where id = $1`,
      [id, QC, `2025/${id}.pdf`]);
    return id;
  }

  before(async () => {
    ordId = await published({ doc_id: "ORD-2025-001", title: "Curfew ordinance" });
    resId = await published({ doc_id: "RES-2025-001", title: "Resolution of thanks", doc_type: "resolution" });
    amendId = await published({
      doc_id: "ORD-2025-002", title: "Amending the curfew ordinance", supersedes_document_id: ordId, relation: "amends",
    });
  });

  const status = async (id: string) =>
    (await db.as<{ legal_status: string }>(anon, `select legal_status from public.public_documents where id = $1`, [id]))[0]?.legal_status;

  test("each published document has a legal status", async () => {
    assert.equal(await status(ordId), "amended");
    assert.equal(await status(amendId), "enacted");
    assert.equal(await status(resId), "approved");
  });

  test("a repeal outranks an amendment", async () => {
    await published({ doc_id: "ORD-2025-003", title: "Repealing the curfew ordinance", supersedes_document_id: ordId, relation: "repeals" });
    assert.equal(await status(ordId), "repealed");
  });

  test("an unpublished amendment does not change the status", async () => {
    await db.as(user(ids.admin),
      `insert into public.documents (title, doc_type, is_final, access_level, supersedes_document_id, relation)
       values ('Draft amendment', 'ordinance', true, 'public', $1, 'amends')`, [resId]);
    assert.equal(await status(resId), "approved");
  });

  test("the public cannot read internal document columns", async () => {
    for (const col of ["file_path", "uploaded_by", "qc_checklist", "matter_id", "published_by", "*"]) {
      await assert.rejects(db.as(anon, `select ${col} from public.documents`), /permission denied/, col);
    }
    await assert.rejects(db.as(anon, `select file_path from public.public_documents`), /does not exist/);
  });

  test("signed-in users see only public documents through the view", async () => {
    const rows = await db.as<{ id: string }>(user(ids.admin), `select id from public.public_documents where title = 'Draft amendment'`);
    assert.deepEqual(rows, []);
  });

  test("the public sees active officials' names and positions, nothing else", async () => {
    const rows = await db.as<{ name: string }>(anon, `select name from public.users order by name`);
    assert.deepEqual(rows.map((r) => r.name), ["Chair Laws", "Member Agri", "Member Other", "Vice Mayor"]);
    await assert.rejects(db.as(anon, `select email from public.users`), /permission denied/);
  });
});

describe("scheduling", () => {
  let eventId: string;
  let matterId: string;
  const save = (who: string, p: Record<string, unknown>) =>
    db.as<{ id: string }>(user(who), `select public.save_event($1::jsonb) as id`, [JSON.stringify(p)]).then((r) => r[0].id);
  const base = () => ({
    type: "committee_hearing", title: "Hearing on stray animals", starts_at: "2027-01-10T09:00:00+08:00",
    ends_at: "2027-01-10T11:00:00+08:00", venue: "Session Hall", matter_ids: [matterId],
    user_ids: [ids.chair, ids.member], externals: [{ name: "Vet Officer", email: "Vet@Example.test" }],
  });
  const event = async () =>
    (await db.as<{ status: string; sequence: number }>("postgres", `select status, sequence from public.events where id = $1`, [eventId]))[0];
  const invites = () =>
    db.as<{ user_id: string | null; external_email: string | null; response: string }>(
      "postgres", `select user_id, external_email, response from public.event_invites where event_id = $1 order by external_email nulls first, user_id`, [eventId]);
  const inviteOf = async (who: string) =>
    (await db.as<{ id: string }>("postgres", `select id from public.event_invites where event_id = $1 and user_id = $2`, [eventId, who]))[0].id;
  const notices = (who: string, type: string) =>
    db.as("postgres", `select 1 from public.notifications where user_id = $1 and event_id = $2 and type = $3`, [who, eventId, type]);

  before(async () => {
    ({ id: matterId } = await registerMatter(ids.admin, { type: "ORD", subject: "Stray animals", source: "x" }));
  });

  test("members cannot schedule events", async () => {
    await assert.rejects(save(ids.member, base()), /Only the SB Secretary/);
  });

  test("staff schedule an event with its matters and invitees in one step", async () => {
    eventId = await save(ids.staff, base());
    const links = await db.as("postgres", `select matter_id from public.event_matters where event_id = $1`, [eventId]);
    assert.equal(links.length, 1);
    const rows = await invites();
    assert.equal(rows.length, 3);
    assert.equal(rows[2].external_email, "vet@example.test");
    assert.deepEqual(await event(), { status: "scheduled", sequence: 0 });
  });

  test("invitees with accounts are notified", async () => {
    assert.equal((await notices(ids.chair, "event_invite")).length, 1);
  });

  test("a bad outside email is refused", async () => {
    await assert.rejects(save(ids.staff, { ...base(), externals: [{ name: "x", email: "not-an-email" }] }), /email/);
  });

  test("changing the venue updates calendars but keeps answers", async () => {
    await db.as(user(ids.chair), `select public.respond_to_invite($1, 'accepted')`, [await inviteOf(ids.chair)]);
    await save(ids.staff, { ...base(), id: eventId, venue: "Municipal Gym" });
    assert.deepEqual(await event(), { status: "scheduled", sequence: 1 });
    const chairInvite = (await invites()).find((i) => i.user_id === ids.chair);
    assert.equal(chairInvite?.response, "accepted");
    assert.equal((await notices(ids.chair, "event_changed")).length, 1);
  });

  test("saving with nothing changed does not bump the sequence", async () => {
    await save(ids.staff, { ...base(), id: eventId, venue: "Municipal Gym" });
    assert.equal((await event()).sequence, 1);
  });

  test("a new time marks it rescheduled and asks everyone to answer again", async () => {
    await save(ids.staff, { ...base(), id: eventId, venue: "Municipal Gym", starts_at: "2027-01-12T09:00:00+08:00", ends_at: "2027-01-12T11:00:00+08:00" });
    assert.deepEqual(await event(), { status: "rescheduled", sequence: 2 });
    assert.deepEqual([...new Set((await invites()).map((i) => i.response))], ["pending"]);
    assert.equal((await notices(ids.member, "event_rescheduled")).length, 1);
  });

  test("removing an invitee removes their invite; editing keeps the others", async () => {
    await save(ids.staff, { ...base(), id: eventId, venue: "Municipal Gym", starts_at: "2027-01-12T09:00:00+08:00",
      ends_at: "2027-01-12T11:00:00+08:00", user_ids: [ids.chair], externals: [] });
    assert.deepEqual((await invites()).map((i) => i.user_id), [ids.chair]);
  });

  test("the sequence cannot be set by hand", async () => {
    await db.as(user(ids.staff), `update public.events set sequence = 99 where id = $1`, [eventId]);
    assert.equal((await event()).sequence, 2);
  });

  test("cancelling notifies invitees, closes answers and locks the event", async () => {
    await db.as(user(ids.staff), `update public.events set status = 'cancelled' where id = $1`, [eventId]);
    assert.deepEqual(await event(), { status: "cancelled", sequence: 3 });
    assert.equal((await notices(ids.chair, "event_cancelled")).length, 1);
    await assert.rejects(
      db.as(user(ids.chair), `select public.respond_to_invite($1, 'declined')`, [await inviteOf(ids.chair)]),
      /cancelled/,
    );
    await assert.rejects(save(ids.staff, { ...base(), id: eventId }), /cancelled/);
  });

  test("staff upload event files into the event's folder only", async () => {
    const put = (name: string) =>
      db.as(user(ids.staff), `insert into storage.objects (bucket_id, name) values ('internal-docs', $1) returning id`, [name]);
    await put(`events/${eventId}/NOTICE.pdf`);
    await assert.rejects(put(`events/00000000-0000-0000-0000-000000000000/x.pdf`), /row-level security/);
    await assert.rejects(put(`events/not-a-uuid/x.pdf`), /row-level security/);
    await assert.rejects(put(`random/x.pdf`), /row-level security/);
    await assert.rejects(
      db.as(user(ids.member), `insert into storage.objects (bucket_id, name) values ('internal-docs', $1)`, [`events/${eventId}/y.pdf`]),
      /row-level security/,
    );
  });
});

describe("following and notifications", () => {
  let matterId: string;
  const notices = (who: string, type = "status_changed") =>
    db.as<{ data: { from: string; to: string } }>("postgres",
      `select data from public.notifications where user_id = $1 and matter_id = $2 and type = $3`, [who, matterId, type]);
  const change = (to: string) =>
    db.as(user(ids.admin), `select public.change_matter_status($1, $2::public.status_code, 'moving on')`, [matterId, to]);

  before(async () => {
    // Lead: Laws (the chair sits there). Responsible: staff.
    [{ id: matterId }] = await db.as<{ id: string }>(user(ids.admin),
      `select (public.register_matter($1::jsonb)).id`,
      [JSON.stringify({ type: "ORD", subject: "Follow test", source: "x", lead_committee_id: lawsCommittee,
        responsible_user_id: ids.staff, required_action: "study",
        completeness: { complete: true, signed: true, attachments: true, dated: true, source_identified: true, readable: true } })]);
  });

  test("registering a matter sends referral notices, not status-change notices", async () => {
    assert.equal((await notices(ids.chair, "new_referral")).length, 1);
    assert.equal((await notices(ids.chair)).length, 0);
  });

  test("committee members and the responsible person follow automatically", async () => {
    const [chair] = await db.as<{ following: boolean; automatic: boolean }>(user(ids.chair), `select * from public.my_follow_state($1)`, [matterId]);
    assert.deepEqual(chair, { following: true, automatic: true });
    const [other] = await db.as<{ following: boolean; automatic: boolean }>(user(ids.outsider), `select * from public.my_follow_state($1)`, [matterId]);
    assert.deepEqual(other, { following: false, automatic: false });
  });

  test("a status change notifies followers but not the person who made it", async () => {
    await change("STD");
    const [n] = await notices(ids.chair);
    assert.deepEqual([n.data.from, n.data.to], ["REF", "STD"]);
    assert.equal((await notices(ids.staff)).length, 1);
    assert.equal((await notices(ids.outsider)).length, 0);
    assert.equal((await notices(ids.admin)).length, 0);
  });

  test("anyone can follow, and anyone can unfollow, even an automatic follower", async () => {
    await db.as(user(ids.outsider), `select public.set_follow($1, true)`, [matterId]);
    await db.as(user(ids.chair), `select public.set_follow($1, false)`, [matterId]);
    await change("HEA");
    assert.equal((await notices(ids.outsider)).length, 1);
    assert.equal((await notices(ids.chair)).length, 1); // still only the first one
  });

  test("follows are private and only changed through set_follow", async () => {
    const rows = await db.as(user(ids.member), `select * from public.matter_follows`);
    assert.deepEqual(rows, []);
    await assert.rejects(
      db.as(user(ids.member), `insert into public.matter_follows values ($1, $2, true)`, [matterId, ids.member]),
      /permission denied/,
    );
  });

  test("restricted matters cannot be followed by people who cannot see them", async () => {
    const { id: secret } = await registerMatter(ids.admin, { type: "COM", subject: "Secret follow", source: "x", access_level: "restricted" });
    await assert.rejects(db.as(user(ids.member), `select public.set_follow($1, true)`, [secret]), /not found/);
  });

  test("the email sender claims each pending notice once", async () => {
    const first = await db.as<{ id: string; email_status: string }>(serviceRole, `select id, email_status from public.claim_notification_emails(500)`);
    assert.ok(first.length > 0);
    assert.ok(first.every((r) => r.email_status === "sending"));
    const second = await db.as(serviceRole, `select id from public.claim_notification_emails(500)`);
    assert.deepEqual(second, []);
  });

  test("members cannot claim emails or read other people's notices", async () => {
    await assert.rejects(db.as(user(ids.member), `select * from public.claim_notification_emails(5)`), /permission denied/);
    const rows = await db.as<{ user_id: string }>(user(ids.chair), `select user_id from public.notifications`);
    assert.ok(rows.every((r) => r.user_id === ids.chair));
  });

  test("each person can turn email notices off for themselves only", async () => {
    await db.as(user(ids.chair), `select public.set_email_notifications(false)`);
    const rows = await db.as<{ id: string; email_notifications: boolean }>("postgres",
      `select id, email_notifications from public.users where id in ($1, $2)`, [ids.chair, ids.member]);
    assert.deepEqual(Object.fromEntries(rows.map((r) => [r.id, r.email_notifications])), { [ids.chair]: false, [ids.member]: true });
  });
});

describe("action items", () => {
  let matterId: string;
  const today = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10); // Manila
  const shift = (days: number) => new Date(Date.parse(today) + days * 86400_000).toISOString().slice(0, 10);
  const add = (fields: Record<string, unknown>, by = ids.staff) => {
    const cols = ["matter_id", ...Object.keys(fields)];
    return db.as<{ id: string; act_no: string }>(user(by),
      `insert into public.actions (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")}) returning id, act_no`,
      [matterId, ...Object.values(fields)]).then((r) => r[0]);
  };
  const row = (id: string) =>
    db.as<Record<string, unknown>>("postgres", `select * from public.actions where id = $1`, [id]).then((r) => r[0]);
  const flagOf = (id: string) =>
    db.as<{ flag: string | null }>(user(ids.member), `select flag from public.action_overview where id = $1`, [id]).then((r) => r[0]?.flag);

  before(async () => {
    ({ id: matterId } = await registerMatter(ids.admin, { type: "ORD", subject: "Action rules", source: "x" }));
  });

  test("flags follow the deadline, and a done action has none", async () => {
    const late = await add({ description: "Late", deadline: shift(-1) });
    const soon = await add({ description: "Soon", deadline: shift(2) });
    const week = await add({ description: "Week", deadline: shift(6) });
    const later = await add({ description: "Later", deadline: shift(30) });
    const waiting = await add({ description: "Waiting", deadline: shift(30), waiting_external: true });
    assert.deepEqual(
      [await flagOf(late.id), await flagOf(soon.id), await flagOf(week.id), await flagOf(later.id), await flagOf(waiting.id)],
      ["red", "orange", "yellow", "green", "black"],
    );
    await db.as(user(ids.staff), `update public.actions set completed_at = now() where id = $1`, [late.id]);
    assert.equal(await flagOf(late.id), null);
  });

  test("a new action cannot start done or verified, and its owner must be active", async () => {
    const a = await add({ description: "Sneaky", completed_at: "2026-01-01", verified_at: "2026-01-01", verified_by: ids.staff });
    const r = await row(a.id);
    assert.equal(r.completed_at, null);
    assert.equal(r.verified_at, null);
    await assert.rejects(add({ description: "Ghost", owner_id: ids.inactive }), /active user/);
  });

  test("the database records who marked it done and when", async () => {
    const a = await add({ description: "Stamp" });
    await db.as(user(ids.staff), `update public.actions set completed_at = '2020-01-01', completed_by = $2 where id = $1`, [a.id, ids.admin]);
    const r = await row(a.id);
    assert.equal(r.completed_by, ids.staff);
    assert.ok(new Date(r.completed_at as string).getFullYear() >= 2026);
  });

  test("the owner marks their own action done; nobody else can through the portal", async () => {
    const a = await add({ description: "Draft report", owner_id: ids.chair, deadline: shift(5) });
    await assert.rejects(db.as(user(ids.member), `select public.complete_my_action($1, 'done')`, [a.id]), /Only the owner/);
    await assert.rejects(db.as(user(ids.chair), `select public.complete_my_action($1, '  ')`, [a.id]), /what was done/);
    // Members cannot update actions directly.
    const changed = await db.as(user(ids.chair), `update public.actions set completed_at = now() where id = $1 returning id`, [a.id]);
    assert.deepEqual(changed, []);
    await db.as(user(ids.chair), `select public.complete_my_action($1, 'Draft sent to the Secretary')`, [a.id]);
    const r = await row(a.id);
    assert.equal(r.completed_by, ids.chair);
    assert.equal(r.completion_note, "Draft sent to the Secretary");
    await assert.rejects(db.as(user(ids.chair), `select public.complete_my_action($1, 'again')`, [a.id]), /already/);
  });

  test("only the SB Secretary verifies, and only a done action", async () => {
    const a = await add({ description: "Verify me" });
    await assert.rejects(db.as(user(ids.admin), `update public.actions set verified_at = now() where id = $1`, [a.id]), /done before verifying/);
    await db.as(user(ids.staff), `update public.actions set completed_at = now() where id = $1`, [a.id]);
    await assert.rejects(db.as(user(ids.staff), `update public.actions set verified_at = now() where id = $1`, [a.id]), /Only the SB Secretary/);
    await db.as(user(ids.admin), `update public.actions set verified_at = '2020-01-01', verified_by = $2 where id = $1`, [a.id, ids.staff]);
    const r = await row(a.id);
    assert.equal(r.verified_by, ids.admin);
    assert.ok(new Date(r.verified_at as string).getFullYear() >= 2026);
  });

  test("a verified action is locked for staff; reopening clears done and verified", async () => {
    const a = await add({ description: "Lock" });
    await db.as(user(ids.staff), `update public.actions set completed_at = now(), completion_note = 'ok' where id = $1`, [a.id]);
    await db.as(user(ids.admin), `update public.actions set verified_at = now() where id = $1`, [a.id]);
    await assert.rejects(db.as(user(ids.staff), `update public.actions set deadline = '2027-01-01' where id = $1`, [a.id]), /verified/);
    await db.as(user(ids.admin), `update public.actions set completed_at = null where id = $1`, [a.id]);
    const r = await row(a.id);
    assert.deepEqual([r.completed_at, r.completed_by, r.completion_note, r.verified_at, r.verified_by], [null, null, null, null, null]);
  });

  test("dependencies stay within the matter and never loop", async () => {
    const first = await add({ description: "First" });
    const second = await add({ description: "Second", depends_on_action_id: first.id });
    await assert.rejects(db.as(user(ids.staff), `update public.actions set depends_on_action_id = $1 where id = $1`, [first.id]), /itself/);
    await assert.rejects(db.as(user(ids.staff), `update public.actions set depends_on_action_id = $2 where id = $1`, [first.id, second.id]), /loop/);
    const { id: other } = await registerMatter(ids.admin, { type: "ORD", subject: "Other", source: "x" });
    const [elsewhere] = await db.as<{ id: string }>(user(ids.staff),
      `insert into public.actions (matter_id, description) values ($1, 'Elsewhere') returning id`, [other]);
    await assert.rejects(add({ description: "Cross", depends_on_action_id: elsewhere.id }), /same matter/);
  });

  test("the owner is told about a new action, and the Secretary when someone else finishes one", async () => {
    const a = await add({ description: "Notice me", owner_id: ids.member, deadline: shift(10) });
    const assigned = await db.as<{ data: { act_no: string } }>("postgres",
      `select data from public.notifications where user_id = $1 and type = 'action_assigned' and data->>'action_id' = $2`, [ids.member, a.id]);
    assert.equal(assigned[0]?.data.act_no, a.act_no);
    await db.as(user(ids.member), `select public.complete_my_action($1, 'Done it')`, [a.id]);
    const done = await db.as<{ user_id: string; data: { note: string; by: string } }>("postgres",
      `select user_id, data from public.notifications where type = 'action_done' and data->>'action_id' = $1`, [a.id]);
    assert.deepEqual(done.map((d) => [d.user_id, d.data.note, d.data.by]), [[ids.admin, "Done it", "Member Agri"]]);
    // Assigning yourself sends nothing.
    const own = await add({ description: "Mine", owner_id: ids.staff });
    const none = await db.as("postgres", `select 1 from public.notifications where data->>'action_id' = $1`, [own.id]);
    assert.deepEqual(none, []);
  });

  test("the public cannot see actions", async () => {
    await assert.rejects(db.as(anon, `select * from public.action_overview`), /permission denied/);
  });
});

describe("deadline reminders", () => {
  let matterId: string;
  const today = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10); // Manila
  const shift = (days: number) => new Date(Date.parse(today) + days * 86400_000).toISOString().slice(0, 10);
  const queue = () => db.as<{ n: number }>(serviceRole, `select public.queue_deadline_reminders() as n`).then((r) => r[0].n);
  const stageOf = (d: string) => db.as<{ s: string | null }>(user(ids.staff), `select public.reminder_stage($1::date) as s`, [d]).then((r) => r[0].s);
  const reminders = (who: string) =>
    db.as<{ data: { kind: string; stage: string; act_no?: string; ltn: string } }>("postgres",
      `select data from public.notifications where type = 'deadline_reminder' and user_id = $1 order by data->>'reminder_key'`, [who]);
  const addAction = (description: string, owner: string, deadline: string) =>
    db.as<{ id: string }>(user(ids.admin),
      `insert into public.actions (matter_id, description, owner_id, deadline) values ($1, $2, $3, $4) returning id`,
      [matterId, description, owner, deadline]).then((r) => r[0].id);

  before(async () => {
    // Clear reminders other suites' data may have queued, so counts here are exact.
    await queue();
    await db.as("postgres", `delete from public.notifications where type = 'deadline_reminder'`);
    await db.as("postgres", `update public.actions set completed_at = now() where completed_at is null`);
    await db.as("postgres", `update public.matters set target_date = null`);
    ({ id: matterId } = await registerMatter(ids.admin, { type: "ORD", subject: "Reminder rules", source: "x" }));
  });

  test("stages: soon (1-3 days), today, then overdue once a week", async () => {
    assert.deepEqual(
      [await stageOf(shift(4)), await stageOf(shift(3)), await stageOf(shift(1)), await stageOf(shift(0)),
        await stageOf(shift(-1)), await stageOf(shift(-7)), await stageOf(shift(-8)), await stageOf(shift(-15))],
      [null, "soon", "soon", "today", "overdue-0", "overdue-0", "overdue-1", "overdue-2"],
    );
  });

  test("owners and responsible people are reminded once per stage", async () => {
    await addAction("Due soon", ids.chair, shift(2));
    await addAction("Due today", ids.chair, shift(0));
    await addAction("Far away", ids.chair, shift(20));
    const done = await addAction("Already done", ids.chair, shift(0));
    await db.as(user(ids.admin), `update public.actions set completed_at = now() where id = $1`, [done]);
    await db.as(user(ids.admin), `update public.matters set target_date = $2, responsible_user_id = $3 where id = $1`,
      [matterId, shift(-1), ids.staff]);

    assert.equal(await queue(), 3);
    assert.deepEqual((await reminders(ids.chair)).map((r) => r.data.stage).sort(), ["soon", "today"]);
    const [m] = await reminders(ids.staff);
    assert.deepEqual([m.data.kind, m.data.stage], ["matter", "overdue-0"]);
    // Running again the same day adds nothing.
    assert.equal(await queue(), 0);
  });

  test("moving a deadline starts the reminders over; inactive and finished get none", async () => {
    const id = await addAction("Moved", ids.member, shift(1));
    await queue();
    await db.as(user(ids.admin), `update public.actions set deadline = $2 where id = $1`, [id, shift(3)]);
    assert.equal(await queue(), 1);
    assert.equal((await reminders(ids.member)).length, 2);

    await db.as("postgres", `update public.users set active = true where id = $1`, [ids.inactive]);
    await addAction("Former", ids.inactive, shift(0));
    await db.as("postgres", `update public.users set active = false where id = $1`, [ids.inactive]);
    await db.as(user(ids.admin), `update public.matters set status_code = 'CLS' where id = $1`, [matterId]);
    const before = (await reminders(ids.staff)).length;
    assert.equal(await queue(), 0);
    assert.equal((await reminders(ids.staff)).length, before);
  });

  test("only the server can queue reminders or record job runs", async () => {
    await assert.rejects(db.as(user(ids.admin), `select public.queue_deadline_reminders()`), /permission denied/);
    await assert.rejects(db.as(user(ids.admin), `insert into public.scheduled_runs (job, period) values ('x', 'y')`), /permission denied/);
    await db.as(serviceRole, `insert into public.scheduled_runs (job, period) values ('weekly_summary', '2026-W52')`);
    await assert.rejects(db.as(serviceRole, `insert into public.scheduled_runs (job, period) values ('weekly_summary', '2026-W52')`), /duplicate key/);
  });
});
