import type { Metadata } from "next";
import { Placeholder } from "@/components/placeholder";

export const metadata: Metadata = { title: "Documents & publishing" };

export default function ConsoleDocumentsPage() {
  return (
    <Placeholder
      title="Documents & publishing"
      description="File versions from DRAFT_v01 to FINAL_APPROVED, and the quality-check publish flow."
    />
  );
}
