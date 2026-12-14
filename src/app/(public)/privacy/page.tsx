import type { Metadata } from "next";
import { Placeholder } from "@/components/placeholder";

export const metadata: Metadata = { title: "Privacy notice" };

export default function PrivacyPage() {
  return (
    <Placeholder
      title="Privacy notice"
      description="How this site handles personal data under the Data Privacy Act of 2012 (RA 10173)."
    />
  );
}
