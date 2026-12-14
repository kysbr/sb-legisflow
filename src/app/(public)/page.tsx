import { t } from "@/lib/i18n";

export default function PublicHome() {
  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <h1 className="text-3xl font-semibold tracking-tight text-primary sm:text-4xl">
          {t.public.tagline}
        </h1>
        <form action="/browse" role="search" className="flex max-w-2xl gap-2">
          <label htmlFor="q" className="sr-only">
            {t.public.searchPlaceholder}
          </label>
          <input
            id="q"
            name="q"
            type="search"
            placeholder={t.public.searchPlaceholder}
            className="h-12 min-w-0 flex-1 rounded-md border border-input bg-background px-4 text-base shadow-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          />
          <button
            type="submit"
            className="h-12 rounded-md bg-primary px-5 font-medium text-primary-foreground hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {t.public.search}
          </button>
        </form>
      </section>

      <section className="rounded-lg border border-dashed p-6 text-muted-foreground">
        Published ordinances and resolutions will be listed here once the
        Public Portal is built and the SB Secretary publishes them.
      </section>
    </div>
  );
}
