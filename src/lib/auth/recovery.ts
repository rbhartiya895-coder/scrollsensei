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

export async function authorizePasswordSetup(supabase: Supabase) {
  const sessionId = await currentSessionId(supabase);
  if (!sessionId) return false;
  (await cookies()).set(recoveryCookie, sessionId, {
    httpOnly: true, secure: secureSessionCookies(), sameSite: "lax", path: "/", maxAge: 15 * 60,
  });
  return true;
}

export async function canSetPassword(supabase: Supabase) {
  const marker = (await cookies()).get(recoveryCookie)?.value;
  return Boolean(marker && marker === await currentSessionId(supabase));
}

export async function clearPasswordSetup() {
  (await cookies()).delete(recoveryCookie);
}
