"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { LogOut } from "lucide-react";
import { signInWithGoogle, signOut, useUser } from "@/lib/supabase/use-user";

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className="size-3.5">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z" />
      <path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.2C.9 16.5 0 20.1 0 24s.9 7.5 2.6 10.9l7.9-6.2z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-5 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.2C6.6 42.6 14.6 48 24 48z" />
    </svg>
  );
}

/** Sign in with Google, or the signed-in person's avatar with a sign-out menu. */
export function AccountButton() {
  const session = useUser();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close the menu on an outside click or Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (session.status === "loading") {
    return <span aria-hidden className="block size-8 rounded-full bg-black/5" />;
  }

  if (session.status === "signed-out") {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          signInWithGoogle(pathname).catch(() => setBusy(false));
        }}
        className="inline-flex items-center gap-2 rounded-full border border-black/12 bg-white px-3.5 py-1.5 font-mono text-[11px] tracking-wide transition-colors hover:border-black disabled:opacity-50"
      >
        <GoogleMark />
        {busy ? "Opening Google…" : "Sign in"}
      </button>
    );
  }

  const { user } = session;
  const name =
    (user.user_metadata.full_name as string | undefined) ??
    (user.user_metadata.name as string | undefined) ??
    user.email ??
    "Signed in";
  const avatar = user.user_metadata.avatar_url as string | undefined;

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`Account: ${name}`}
        className="flex size-8 items-center justify-center overflow-hidden rounded-full bg-black text-xs font-medium text-white ring-offset-2 transition hover:ring-2 hover:ring-black/20"
      >
        {avatar ? (
          // Google's avatar host refuses requests that carry a referrer.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatar} alt="" referrerPolicy="no-referrer" className="size-full object-cover" />
        ) : (
          name.slice(0, 1).toUpperCase()
        )}
      </button>
      {open ? (
        <div className="absolute top-full right-0 z-50 mt-2 w-64 border border-black/10 bg-white p-1 text-left shadow-sm">
          <div className="px-3 py-2.5">
            <p className="truncate text-sm font-medium">{name}</p>
            {user.email ? (
              <p className="truncate font-mono text-[10px] text-black/50">{user.email}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              void signOut();
            }}
            className="flex w-full items-center gap-2 px-3 py-2 font-mono text-[11px] hover:bg-[#f4f4f4]"
          >
            <LogOut className="size-3.5" /> Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}
