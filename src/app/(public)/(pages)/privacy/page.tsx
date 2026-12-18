import type { Metadata } from "next";
import { OFFICE } from "@/lib/office";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Privacy notice",
  description: "How this site handles personal data under the Data Privacy Act of 2012 (RA 10173).",
};

const UPDATED = "December 2026";

export default function PrivacyPage() {
  return (
    <article className="max-w-measure space-y-8 font-serif text-[1.05rem] leading-relaxed">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold text-navy">Privacy notice</h1>
        <p className="text-sm text-muted-foreground">Last updated {UPDATED}</p>
        <p>
          The {t.org.body} of the {t.org.lgu} respects your privacy. This notice explains what personal data{" "}
          {t.org.system} handles and why, as required by the Data Privacy Act of 2012 (Republic Act No. 10173).
        </p>
      </header>

      <Section title="If you only read this site">
        <p>
          You do not need an account to search, read or download documents, and the site does not ask for your
          name or contact details. It does not use advertising or tracking cookies.
        </p>
        <p>
          Like any website, the services that host it record technical data such as your IP address, browser
          type and the pages you open. These records are used only to keep the site running and secure.
        </p>
      </Section>

      <Section title="Names in published documents">
        <p>
          Ordinances, resolutions and other official records name the officials who authored, sponsored or
          signed them, and sometimes other people the record concerns. They are published because they are public
          records of the Sangguniang Bayan.
        </p>
        <p>
          The {OFFICE.name} reviews every document before it is published. If you believe a published document
          shows personal information that should not be public, please tell the office so it can be reviewed.
        </p>
      </Section>

      <Section title="SB members and staff with accounts">
        <p>
          The Secretary Console and Members Portal are for SB members and staff only. For these accounts the system
          keeps each person&apos;s name, official email address, position and role, a record of sign-ins, and a
          record of the changes each person makes to legislative records. This is needed to manage the
          Sangguniang Bayan&apos;s records and to keep them accountable, as part of the municipality&apos;s public
          functions. A sign-in cookie is set only when an account signs in.
        </p>
      </Section>

      <Section title="How long records are kept">
        <p>
          Legislative records are kept for as long as the law requires, following the records disposition
          schedules of the National Archives of the Philippines.
        </p>
      </Section>

      <Section title="Your rights">
        <p>Under the Data Privacy Act you have the right to:</p>
        <ul className="list-disc space-y-1 pl-6">
          <li>be informed about how your personal data is processed;</li>
          <li>access your personal data, and have it corrected if it is wrong;</li>
          <li>object to processing, or ask for data to be blocked or removed, where the law allows;</li>
          <li>file a complaint with the National Privacy Commission, and claim damages where the law allows.</li>
        </ul>
      </Section>

      <Section title="Contact">
        <p>
          For questions or requests about your personal data, contact the municipality&apos;s Data Protection
          Officer through the {OFFICE.name}, {OFFICE.address}
          {OFFICE.email ? (
            <>
              , or email{" "}
              <a href={`mailto:${OFFICE.email}`} className="text-primary underline underline-offset-4">{OFFICE.email}</a>
            </>
          ) : null}
          .
        </p>
      </Section>
    </article>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}
