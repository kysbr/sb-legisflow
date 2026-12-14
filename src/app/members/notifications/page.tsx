import type { Metadata } from "next";
import { Placeholder } from "@/components/placeholder";

export const metadata: Metadata = { title: "Notifications" };

export default function MembersNotificationsPage() {
  return (
    <Placeholder
      title="Notifications"
      description="New referrals, invites, approaching deadlines and status changes on matters you follow."
    />
  );
}
