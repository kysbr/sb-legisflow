import type { Metadata } from "next";
import { Placeholder } from "@/components/placeholder";

export const metadata: Metadata = { title: "Calendar & scheduling" };

export default function ConsoleCalendarPage() {
  return (
    <Placeholder
      title="Calendar & scheduling"
      description="Committee hearings, regular and special sessions, and learning sessions, with invitations and RSVPs."
    />
  );
}
