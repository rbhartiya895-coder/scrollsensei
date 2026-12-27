import { NextResponse, type NextRequest } from "next/server";
import { clearPasswordSetup } from "@/lib/auth/recovery";
import { getConfiguredAppOrigin } from "@/lib/http/origin";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const origin = getConfiguredAppOrigin();
  if (!origin || new URL(origin).host !== request.headers.get("host")) {
    return new Response("Invalid account callback origin.", { status: 400 });
  }
  const code = request.nextUrl.searchParams.get("code");
  let destination = "/auth/login?oauth=failed";
  if (process.env.ENABLE_GOOGLE_AUTH === "true" && code && code.length <= 256) {
    try {
      const result = await (await createClient())?.auth.exchangeCodeForSession(code);
      if (result?.data.session && !result.error) {
        await clearPasswordSetup();
        destination = "/profile";
      }
    } catch {
      // A fresh sign-in attempt uses a new PKCE verifier.
    }
  }
  return NextResponse.redirect(new URL(destination, origin), {
    headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
  });
}
