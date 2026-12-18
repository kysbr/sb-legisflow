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
        <h1 className="text-3xl font-semibold text-navy">Browse by subject</h1>
        <p className="text-muted-foreground">Every published document is filed under one subject area.</p>
      </div>
      <ul className="grid border-t border-rule sm:grid-cols-2 sm:gap-x-10 lg:grid-cols-3">
        {categories.map((c) =>
          c.count > 0 ? (
            <li key={c.code}>
              <Link
                href={`/browse?category=${c.code}`}
                className="flex h-full items-center justify-between gap-3 border-b border-rule py-3 font-medium text-primary hover:bg-muted hover:underline underline-offset-4"
              >
                {c.name}
                <span className="text-sm text-muted-foreground">
                  {c.count} {c.count === 1 ? "document" : "documents"}
                </span>
              </Link>
            </li>
          ) : (
            <li key={c.code} className="flex items-center justify-between gap-3 border-b border-rule py-3 text-muted-foreground">
              {c.name}
              <span className="text-sm">None yet</span>
            </li>
          ),
        )}
      </ul>
    </div>
  );
}
