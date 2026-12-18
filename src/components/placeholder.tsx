import { t } from "@/lib/i18n";

/** Marks a screen that exists in the navigation but is built in a later step. */
export function Placeholder({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <section className="space-y-3">
      <h1 className="text-2xl font-bold tracking-tight text-navy">{title}</h1>
      <p className="max-w-prose text-muted-foreground">{description}</p>
      <p className="inline-block rounded-md border border-dashed border-border px-3 py-1.5 text-sm text-muted-foreground">
        {t.common.comingSoon}
      </p>
    </section>
  );
}
