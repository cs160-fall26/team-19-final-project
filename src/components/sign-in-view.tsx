"use client";

import Link from "next/link";
import { useState } from "react";
import { LimeCta } from "@/components/lime-cta";
import { signInWithGoogle } from "@/lib/supabase/use-user";

/** Where a failed sign-in lands, with the reason and a way to try again. */
export function SignInView({ error, next }: { error: string | null; next: string }) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  return (
    <div className="flex min-h-full flex-1 flex-col items-center justify-center gap-6 bg-[#f4f4f4] px-6 text-center">
      <Link
        href="/"
        className="font-[family-name:var(--font-geist-pixel-square)] text-2xl tracking-tight"
      >
        world material library
      </Link>
      <p className="max-w-sm font-mono text-[11px] leading-relaxed text-black/60">
        Sign in with Google to keep your references and generated designs in
        your own account.
      </p>
      {error || failure ? (
        <p role="alert" className="max-w-sm font-mono text-xs leading-relaxed text-red-600">
          {failure ?? error}
          {(failure ?? error ?? "").toLowerCase().includes("access") ||
          (failure ?? error ?? "").toLowerCase().includes("denied")
            ? " While the app is in testing, only accounts on its test-user list can sign in."
            : ""}
        </p>
      ) : null}
      <LimeCta
        disabled={busy}
        onClick={() => {
          setBusy(true);
          setFailure(null);
          signInWithGoogle(next).catch((cause: unknown) => {
            setFailure(cause instanceof Error ? cause.message : "Could not start sign-in.");
            setBusy(false);
          });
        }}
      >
        {busy ? "Opening Google…" : "Continue with Google"}
      </LimeCta>
      <Link href={next} className="font-mono text-[11px] text-black/50 underline underline-offset-4">
        Back
      </Link>
    </div>
  );
}
