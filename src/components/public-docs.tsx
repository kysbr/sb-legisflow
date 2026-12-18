import Link from "next/link";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { docHeading, legalStatusLabel, type PublicDocRow } from "@/lib/public-docs";
import { TONE_CLASSES } from "@/lib/status";
import { t } from "@/lib/i18n";

const STATUS_TONE: Record<string, keyof typeof TONE_CLASSES> = {
  enacted: "success",
  approved: "success",
  amended: "warning",
  repealed: "done",
  published: "info",
};

/** A document's legal status, always written out in words. */
export function LegalStatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-sm font-medium whitespace-nowrap",
        TONE_CLASSES[STATUS_TONE[status] ?? "info"],
        className,
      )}
    >
      {legalStatusLabel(status)}
    </span>
  );
}

/** Search box shared by the home and browse pages. Plain GET form: works without JavaScript. */
export function SearchBox({ defaultValue, size = "lg" }: { defaultValue?: string; size?: "lg" | "md" }) {
  const h = size === "lg" ? "h-12" : "h-11";
  return (
    <form action="/browse" role="search" className="flex max-w-measure">
      <label htmlFor="q" className="sr-only">
        {t.public.searchPlaceholder}
      </label>
      <input
        id="q"
        name="q"
        type="search"
        defaultValue={defaultValue}
        placeholder={t.public.searchPlaceholder}
        className={cn(
          h,
          "min-w-0 flex-1 rounded-l-sm border border-r-0 border-input bg-background px-4 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40",
        )}
      />
      <button
        type="submit"
        className={cn(
          h,
          "rounded-r-sm bg-primary px-5 font-semibold text-primary-foreground hover:bg-navy focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none",
        )}
      >
        {t.public.search}
      </button>
    </form>
  );
}

/** A list of published documents, each linking to its own page. */
export function DocList({ docs }: { docs: PublicDocRow[] }) {
  return (
    <ul className="divide-y divide-rule border-y border-rule">
      {docs.map((d) => (
        <li key={d.id}>
          <Link
            href={`/documents/${d.doc_id}`}
            className="group block space-y-1.5 py-4 hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none sm:px-3"
          >
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">{docHeading(d)}</span>
              <LegalStatusBadge status={d.legal_status} />
              {d.date_approved && <span>Approved {formatDate(d.date_approved)}</span>}
            </span>
            <span className="block font-serif text-lg font-semibold text-primary underline-offset-4 group-hover:underline">
              {d.title}
            </span>
            {d.summary && <span className="line-clamp-2 block text-sm text-muted-foreground">{d.summary}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function EmptyNote({ children }: { children: React.ReactNode }) {
  return <p className="border-y border-dashed border-rule py-6 text-muted-foreground">{children}</p>;
}
