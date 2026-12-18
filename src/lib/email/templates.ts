/**
 * Email wording for every kind of notice. Plain functions with no imports
 * except the .ics builder, so they can be unit-tested. Every email has a plain
 * text part and a simple HTML part with all values escaped.
 */
import { buildIcs, icsFileName, type IcsEvent } from "../ics.ts";

export type EmailEvent = IcsEvent & { when: string; matters: { ltn: string; subject: string }[] };

export type EmailInput =
  | { kind: "new_referral"; name: string; appUrl: string; ltn: string; subject: string; note?: string }
  | { kind: "action_assigned"; name: string; appUrl: string; ltn: string; subject: string; actNo: string; description: string; deadline: string | null }
  | { kind: "action_done"; name: string; appUrl: string; ltn: string; subject: string; actNo: string; description: string; by: string | null; note: string | null; actionId: string }
  | { kind: "status_changed"; name: string; appUrl: string; ltn: string; subject: string; from: string; to: string; note: string | null }
  | {
      kind: "event_invite" | "event_rescheduled" | "event_changed" | "event_cancelled";
      name: string | null;
      /** Null for outside guests, who have no account. */
      appUrl: string | null;
      event: EmailEvent;
    };

export type RenderedEmail = { subject: string; text: string; html: string; ics?: { fileName: string; content: string } };

const SIGNATURE = "Office of the SB Secretary\nSangguniang Bayan of Del Gallego, Camarines Sur";

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** Paragraphs separated by blank lines; a line that is a URL becomes a link. */
function toHtml(text: string): string {
  const paragraphs = text.split(/\n{2,}/).map((p) => {
    const lines = p.split("\n").map((line) =>
      /^https?:\/\/\S+$/.test(line) ? `<a href="${escapeHtml(line)}">${escapeHtml(line)}</a>` : escapeHtml(line),
    );
    return `<p style="margin:0 0 16px">${lines.join("<br>")}</p>`;
  });
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1f2937;max-width:600px">${paragraphs.join("")}</div>`;
}

function finish(subject: string, body: string, ics?: RenderedEmail["ics"]): RenderedEmail {
  const text = `${body}\n\n${SIGNATURE}\n`;
  return { subject, text, html: toHtml(text), ics };
}

const greet = (name: string | null) => (name ? `Good day, ${name}.` : "Good day.");

export function renderEmail(input: EmailInput): RenderedEmail {
  switch (input.kind) {
    case "new_referral": {
      const link = `${input.appUrl}/members/matters/${input.ltn}`;
      return finish(
        `New referral: ${input.ltn}`,
        [
          greet(input.name),
          `A matter has been referred to you or your committee:\n${input.ltn}\n${input.subject}`,
          "Please open it and press \"Acknowledge receipt\" so the SB Office knows you have received it.",
          link,
        ].join("\n\n"),
      );
    }
    case "action_assigned": {
      return finish(
        `New action item: ${input.actNo}${input.deadline ? ` (due ${input.deadline})` : ""}`,
        [
          greet(input.name),
          `You are the owner of a new action item:\n${input.actNo}: ${input.description}${input.deadline ? `\nDeadline: ${input.deadline}` : ""}`,
          `It is for ${input.ltn}\n${input.subject}`,
          "When it is done, open the matter and press \"Mark done\". The SB Secretary will then verify it.",
          `${input.appUrl}/members/matters/${input.ltn}`,
        ].join("\n\n"),
      );
    }
    case "action_done": {
      return finish(
        `Please verify: ${input.actNo} is done`,
        [
          greet(input.name),
          `${input.by ?? "The owner"} marked this action item done:\n${input.actNo}: ${input.description}\nfor ${input.ltn} ${input.subject}`,
          input.note ? `What was done:\n${input.note}` : null,
          "Please check it and verify it in the Secretary Console.",
          `${input.appUrl}/console/actions/${input.actionId}`,
        ].filter(Boolean).join("\n\n"),
      );
    }
    case "status_changed": {
      const link = `${input.appUrl}/members/matters/${input.ltn}`;
      return finish(
        `${input.ltn} is now: ${input.to}`,
        [
          greet(input.name),
          `A matter you follow has moved from "${input.from}" to "${input.to}":\n${input.ltn}\n${input.subject}`,
          input.note ? `Note from the SB Office:\n${input.note}` : null,
          link,
          "You get these because you follow this matter. You can unfollow it on the matter's page.",
        ].filter(Boolean).join("\n\n"),
      );
    }
    default: {
      const e = input.event;
      const prefix = {
        event_invite: "Invitation",
        event_rescheduled: "Rescheduled",
        event_changed: "Updated",
        event_cancelled: "Cancelled",
      }[input.kind];
      const lead = {
        event_invite: "You are invited to:",
        event_rescheduled: "This event has moved to a new date or time:",
        event_changed: "The details of this event have changed. Here is the latest:",
        event_cancelled: "This event has been cancelled:",
      }[input.kind];
      const where = [e.venue, e.onlineLink].filter(Boolean).join("\n");
      const ask = input.kind === "event_cancelled"
        ? "The attached calendar file removes it from your calendar."
        : input.appUrl
          ? input.kind === "event_changed"
            ? "Open the invitation to see the details. The attached file updates your calendar."
            : "Please answer the invitation (Accept, Tentative or Decline). The attached file adds it to your calendar."
          : "Please reply to this email or contact the SB Office to confirm whether you can attend. The attached file adds it to your calendar.";
      return finish(
        `${prefix}: ${e.title} (${e.when})`,
        [
          greet(input.name),
          `${lead}\n${e.title}\n${e.when}${where ? `\n${where}` : ""}`,
          e.matters.length ? `Matters: ${e.matters.map((m) => `${m.ltn} ${m.subject}`).join("; ")}` : null,
          e.agenda && input.kind !== "event_cancelled" ? `Agenda:\n${e.agenda}` : null,
          ask,
          input.appUrl ? `${input.appUrl}/members/calendar/${e.id}` : null,
        ].filter(Boolean).join("\n\n"),
        { fileName: icsFileName(e.title, e.startsAt), content: buildIcs(e) },
      );
    }
  }
}
