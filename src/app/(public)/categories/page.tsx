import type { Metadata } from "next";
import Link from "next/link";
import { getPublicIndex } from "@/lib/public-docs";

export const metadata: Metadata = {
  title: "Subjects",
  description: "Browse the published ordinances and resolutions of the Sangguniang Bayan of Del Gallego by subject.",
};

export default async function CategoriesPage() {
  const { categories } = await getPublicIndex();

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-navy">Browse by subject</h1>
        <p className="text-muted-foreground">Every published document is filed under one subject area.</p>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((c) =>
          c.count > 0 ? (
            <li key={c.code}>
              <Link
                href={`/browse?category=${c.code}`}
                className="flex h-full items-center justify-between gap-3 rounded-xl border bg-card shadow-xs p-4 font-medium hover:bg-muted"
              >
                {c.name}
                <span className="text-sm text-muted-foreground">
                  {c.count} {c.count === 1 ? "document" : "documents"}
                </span>
              </Link>
            </li>
          ) : (
            <li key={c.code} className="flex items-center justify-between gap-3 rounded-lg border border-dashed p-4 text-muted-foreground">
              {c.name}
              <span className="text-sm">None yet</span>
            </li>
          ),
        )}
      </ul>
    </div>
  );
}
