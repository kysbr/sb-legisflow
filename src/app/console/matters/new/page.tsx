import type { Metadata } from "next";
import { Placeholder } from "@/components/placeholder";

export const metadata: Metadata = { title: "New matter" };

export default function ConsoleMattersNewPage() {
  return (
    <Placeholder
      title="New matter"
      description="Register, Upload, Assign, Route: the 4-click wizard that gives each matter its Legislative Tracking Number."
    />
  );
}
