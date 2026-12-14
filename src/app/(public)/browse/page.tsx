import type { Metadata } from "next";
import { Placeholder } from "@/components/placeholder";

export const metadata: Metadata = { title: "Browse documents" };

export default function BrowsePage() {
  return (
    <Placeholder
      title="Browse documents"
      description="Search and filter enacted ordinances, approved resolutions and other public records by type, year, subject, committee and status."
    />
  );
}
