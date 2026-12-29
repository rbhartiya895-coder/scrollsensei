import "server-only";

import { cookies } from "next/headers";
import { secureSessionCookies } from "../deployment";
import { pendingEmailCode, type EmailCodeType } from "./contracts";

const pendingCookie = "scrollsensei-email-code";
const options = () => ({ httpOnly: true, secure: secureSessionCookies(), sameSite: "lax" as const, path: "/auth" });

/** Remembers which address is being verified on this device, so a phone can switch to its mail app and back. */
export async function rememberEmailCode(type: EmailCodeType, email: string) {
  (await cookies()).set(pendingCookie, JSON.stringify({ type, email }), { ...options(), maxAge: 60 * 60 });
}

export async function getPendingEmailCode() {
  try {
    return pendingEmailCode.safeParse(JSON.parse((await cookies()).get(pendingCookie)?.value ?? "null")).data ?? null;
  } catch {
    return null;
  }
}

export async function clearPendingEmailCode() {
  (await cookies()).set(pendingCookie, "", { ...options(), maxAge: 0 });
}
