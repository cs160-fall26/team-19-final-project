import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

/** Only paths inside this app, so the sign-in link cannot send people elsewhere. */
function safeNext(value: string | null): string {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/";
}

/**
 * The address the browser actually used. In development Next reports its own
 * origin as "localhost" even when the page was opened at 127.0.0.1; sending
 * someone to the other name would lose the session cookie, which browsers
 * keep per host.
 */
function browserOrigin(request: NextRequest): string {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto =
    request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol.replace(":", "");
  return host ? `${proto}://${host}` : request.nextUrl.origin;
}

/**
 * Google sends the person back to Supabase, and Supabase sends them here with
 * a one-time code, which becomes the session cookie.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const origin = browserOrigin(request);
  const next = safeNext(searchParams.get("next"));
  const code = searchParams.get("code");
  const failure = searchParams.get("error_description") ?? searchParams.get("error");

  if (code && !failure) {
    const supabase = await supabaseServer();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, origin));
    return NextResponse.redirect(
      new URL(`/signin?error=${encodeURIComponent(error.message)}&next=${encodeURIComponent(next)}`, origin),
    );
  }
  return NextResponse.redirect(
    new URL(
      `/signin?error=${encodeURIComponent(failure ?? "Sign-in did not finish.")}&next=${encodeURIComponent(next)}`,
      origin,
    ),
  );
}
