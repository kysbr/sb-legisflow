import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Seal } from "@/components/seal";
import { t } from "@/lib/i18n";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: t.auth.signIn };

export default function LoginPage() {
  return (
    <main id="main" className="flex flex-1 items-center justify-center bg-muted px-4 py-10">
      <div className="w-full max-w-sm space-y-6 rounded-sm border border-rule border-t-4 border-t-highlight bg-card p-6">
        <div className="flex items-center gap-3">
          <Seal />
          <div className="leading-tight">
            <h1 className="font-semibold">{t.org.system}</h1>
            <p className="text-sm text-muted-foreground">{t.auth.subtitle}</p>
          </div>
        </div>
        <Suspense>
          <LoginForm />
        </Suspense>
        <p className="text-sm text-muted-foreground">{t.auth.help}</p>
        <Link href="/" className="inline-block text-sm text-primary underline underline-offset-4">
          {t.auth.backToPublic}
        </Link>
      </div>
    </main>
  );
}
