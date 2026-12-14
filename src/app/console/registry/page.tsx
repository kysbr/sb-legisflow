import type { Metadata } from "next";
import { Placeholder } from "@/components/placeholder";

export const metadata: Metadata = { title: "Legislative Registry" };

export default function ConsoleRegistryPage() {
  return (
    <Placeholder
      title="Legislative Registry"
      description="Every matter under its LTN, with search, filters and CSV export."
    />
  );
}
