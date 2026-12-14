import type { Metadata } from "next";
import { Placeholder } from "@/components/placeholder";

export const metadata: Metadata = { title: "Actions & deadlines" };

export default function ConsoleActionsPage() {
  return (
    <Placeholder
      title="Actions & deadlines"
      description="Action items with owners, deadlines and traffic-light flags."
    />
  );
}
