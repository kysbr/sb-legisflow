import type { Metadata } from "next";
import { Placeholder } from "@/components/placeholder";

export const metadata: Metadata = { title: "My committees" };

export default function MembersCommitteesPage() {
  return (
    <Placeholder
      title="My committees"
      description="Your committees' matters, upcoming hearings and committee report drafts."
    />
  );
}
