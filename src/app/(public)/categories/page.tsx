import type { Metadata } from "next";
import { Placeholder } from "@/components/placeholder";

export const metadata: Metadata = { title: "Categories" };

export default function CategoriesPage() {
  return (
    <Placeholder
      title="Categories"
      description="Browse public documents by subject area, from Environment to Senior Citizens/PWD."
    />
  );
}
