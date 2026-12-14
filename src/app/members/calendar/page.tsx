import type { Metadata } from "next";
import { Placeholder } from "@/components/placeholder";

export const metadata: Metadata = { title: "Calendar & invites" };

export default function MembersCalendarPage() {
  return (
    <Placeholder
      title="Calendar & invites"
      description="Hearings and sessions you are invited to. Accept, decline or mark tentative."
    />
  );
}
