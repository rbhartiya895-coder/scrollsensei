import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { secureSessionCookies } from "../deployment";
import { authFetch } from "./auth-fetch";
import { getSupabaseConfig } from "./config";

export async function refreshSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const config = getSupabaseConfig();
  if (config) {
    const supabase = createServerClient(config.url, config.key, {
      global: { fetch: authFetch },
      cookieOptions: { secure: secureSessionCookies(), httpOnly: true, sameSite: "lax" },
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          const nextResponse = NextResponse.next({ request });
          for (const cookie of response.cookies.getAll()) nextResponse.cookies.set(cookie);
          for (const { name, value, options } of cookiesToSet) {
            nextResponse.cookies.set(name, value, options);
          }
          for (const [name, value] of Object.entries(headers)) {
            nextResponse.headers.set(name, value);
          }
          response = nextResponse;
        },
      },
    });

    try {
      await supabase.auth.getClaims();
    } catch {
      // The pages and server actions verify identity independently.
    }
  }

  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
