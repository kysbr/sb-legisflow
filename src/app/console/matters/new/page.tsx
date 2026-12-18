import type { Metadata } from "next";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { getLookups } from "@/lib/data";
import { manilaNowForInput } from "@/lib/format";
import { NewMatterWizard } from "./wizard";

export const metadata: Metadata = { title: "New matter" };

export default function NewMatterPage() {
  return (
    <div className="max-w-3xl space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-navy">New matter</h1>
        <p className="text-muted-foreground">Register, upload, assign and route. The LTN is generated when you route.</p>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <WizardLoader />
      </Suspense>
    </div>
  );
}

async function WizardLoader() {
  const [user, lookups] = await Promise.all([getCurrentUser(), getLookups()]);
  return <NewMatterWizard {...lookups} currentUserId={user?.id ?? ""} now={manilaNowForInput()} />;
}
