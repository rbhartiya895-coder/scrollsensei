import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { secureSessionCookies } from "../deployment";
import { authFetch } from "./auth-fetch";
import { getSupabaseConfig } from "./config";

export async function createClient() {
  const config = getSupabaseConfig();
  if (!config) return null;

  const cookieStore = await cookies();
  return createServerClient(config.url, config.key, {
    global: { fetch: authFetch },
    cookieOptions: { secure: secureSessionCookies(), httpOnly: true, sameSite: "lax" },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components are read-only. The proxy handles session refresh.
        }
      },
    },
  });
}

/** Never reads or writes this browser's session, so it can confirm an address without signing the device in. */
export function createSessionlessClient() {
  const config = getSupabaseConfig();
  return config && createSupabaseClient(config.url, config.key, {
    global: { fetch: authFetch }, auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
