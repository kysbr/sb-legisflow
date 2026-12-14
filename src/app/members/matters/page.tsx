import type { Metadata } from "next";
import { Placeholder } from "@/components/placeholder";

export const metadata: Metadata = { title: "Matter tracker" };

export default function MembersMattersPage() {
  return (
    <Placeholder
      title="Matter tracker"
      description="Where every matter stands, what is next, and when it is due."
    />
  );
}
