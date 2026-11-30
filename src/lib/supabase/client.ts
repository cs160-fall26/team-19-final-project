"use client";

import { createBrowserClient } from "@supabase/ssr";
import { supabaseEnv } from "@/lib/supabase/env";

/**
 * Supabase in the browser. The session lives in cookies, so the server sees
 * the same signed-in user. createBrowserClient returns one shared instance.
 */
export function supabaseBrowser() {
  const { url, key } = supabaseEnv();
  return createBrowserClient(url, key);
}
