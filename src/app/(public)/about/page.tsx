import type { Metadata } from "next";
import { getOfficials } from "@/lib/public-docs";
import { OFFICE } from "@/lib/office";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "About the Sangguniang Bayan",
  description: "Members, committees and contact details of the Sangguniang Bayan of Del Gallego, Camarines Sur.",
};

export default async function AboutPage() {
  const { presiding, members, committees } = await getOfficials();

  return (
    <div className="max-w-3xl space-y-10">
      <section className="space-y-3">
        <h1 className="text-2xl font-bold tracking-tight text-navy">About the Sangguniang Bayan</h1>
        <p>
          The {t.org.body} is the legislative body of the {t.org.lgu}, {t.org.province}. It enacts municipal
          ordinances, approves resolutions and reviews the ordinances of the barangays, under the Local Government
          Code of 1991 (Republic Act No. 7160).
        </p>
        <p>
          This site publishes the documents the Sangguniang Bayan has enacted or approved, so that anyone can read
          them. Every document is checked by the {OFFICE.name} before it is published.
        </p>
      </section>

      {(presiding.length > 0 || members.length > 0) && (
        <section aria-labelledby="members" className="space-y-3">
          <h2 id="members" className="text-xl font-semibold tracking-tight">Members</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {[...presiding, ...members].map((p) => (
              <li key={p.id} className="rounded-xl border bg-card shadow-xs p-4">
                <p className="font-medium">{p.name}</p>
                <p className="text-sm text-muted-foreground">{p.position ?? t.roles[p.role as keyof typeof t.roles]}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {committees.length > 0 && (
        <section aria-labelledby="committees" className="space-y-3">
          <h2 id="committees" className="text-xl font-semibold tracking-tight">Standing committees</h2>
          <ul className="divide-y rounded-xl border bg-card shadow-xs">
            {committees.map((c) => (
              <li key={c.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 p-4">
                <span className="font-medium">Committee on {c.name}</span>
                {c.chair && <span className="text-sm text-muted-foreground">Chair: {c.chair}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="contact" className="space-y-3">
        <h2 id="contact" className="text-xl font-semibold tracking-tight">Contact the office</h2>
        <dl className="grid gap-x-6 gap-y-2 rounded-xl border bg-card shadow-xs p-4 sm:grid-cols-[auto_1fr]">
          <dt className="text-muted-foreground">Office</dt>
          <dd className="font-medium">{OFFICE.name}</dd>
          <dt className="text-muted-foreground">Address</dt>
          <dd>{OFFICE.address}</dd>
          <dt className="text-muted-foreground">Office hours</dt>
          <dd>{OFFICE.hours}</dd>
          {OFFICE.phone && (<><dt className="text-muted-foreground">Phone</dt><dd><a href={`tel:${OFFICE.phone.replace(/[^\d+]/g, "")}`} className="text-primary underline underline-offset-4">{OFFICE.phone}</a></dd></>)}
          {OFFICE.email && (<><dt className="text-muted-foreground">Email</dt><dd><a href={`mailto:${OFFICE.email}`} className="text-primary underline underline-offset-4">{OFFICE.email}</a></dd></>)}
        </dl>
      </section>

      <section id="certified-copies" aria-labelledby="certified" className="scroll-mt-6 space-y-3">
        <h2 id="certified" className="text-xl font-semibold tracking-tight">Certified true copies</h2>
        <p>
          The copies on this site are for reference only. To get a certified true copy of an ordinance or
          resolution, visit the {OFFICE.name} during office hours. Bring a valid ID and the document&apos;s number
          (for example, Ordinance No. 3, Series of 2026). Fees, if any, follow the municipal revenue code.
        </p>
      </section>
    </div>
  );
}
