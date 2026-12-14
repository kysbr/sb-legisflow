import type { Metadata } from "next";
import { Placeholder } from "@/components/placeholder";

export const metadata: Metadata = { title: "About the Sangguniang Bayan" };

export default function AboutPage() {
  return (
    <Placeholder
      title="About the Sangguniang Bayan"
      description="SB members, committees, office hours, and how to request a certified copy."
    />
  );
}
