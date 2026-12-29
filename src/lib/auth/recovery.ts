import "server-only";

import { cookies } from "next/headers";
import { secureSessionCookies } from "../deployment";
import type { createClient } from "../supabase/server";

type Supabase = NonNullable<Awaited<ReturnType<typeof createClient>>>;
const recoveryCookie = "scrollsensei-password-recovery";

async function currentSessionId(supabase: Supabase) {
  const { data, error } = await supabase.auth.getClaims();
  return !error && data?.claims.is_anonymous !== true && typeof data?.claims.session_id === "string"
    ? data.claims.session_id : null;
}

/** A setup opened from an emailed link ends signed out, because that device only proved who owns the inbox. */
export async function authorizePasswordSetup(supabase: Supabase, startedFrom: "code" | "link") {
  const sessionId = await currentSessionId(supabase);
  if (!sessionId) return false;
  (await cookies()).set(recoveryCookie, `${startedFrom}:${sessionId}`, {
    httpOnly: true, secure: secureSessionCookies(), sameSite: "lax", path: "/", maxAge: 15 * 60,
  });
  return true;
}

export async function canSetPassword(supabase: Supabase) {
  return await passwordSetupSource(supabase) !== null;
}

export async function passwordSetupSource(supabase: Supabase): Promise<"code" | "link" | null> {
  const [source, marker] = (await cookies()).get(recoveryCookie)?.value.split(":") ?? [];
  if (!marker || (source !== "code" && source !== "link")) return null;
  return marker === await currentSessionId(supabase) ? source : null;
}

export async function clearPasswordSetup() {
  (await cookies()).delete(recoveryCookie);
}
