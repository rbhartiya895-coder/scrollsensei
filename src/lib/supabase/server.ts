import { createServerClient } from "@supabase/ssr";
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
