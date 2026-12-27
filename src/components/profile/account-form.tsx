"use client";

import { useActionState, useCallback, useState } from "react";
import { confirmEmailLink, logOut, requestGuestUpgrade, startGoogleLogin, submitAccountForm } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";
import type { AuthFeedback, AuthMode } from "@/lib/auth/contracts";
import { GuestCaptcha } from "./guest-captcha";

const initialFeedback: AuthFeedback = { message: "", attempt: 0 };
const submitLabel: Record<AuthMode, string> = {
  login: "Sign in", signup: "Create account", "forgot-password": "Send reset link", "reset-password": "Set password",
};

export function AccountForm({ mode, siteKey, switchingGuest }: {
  mode: AuthMode; siteKey: string | null; switchingGuest: boolean;
}) {
  const [result, submit, pending] = useActionState(submitAccountForm.bind(null, mode), initialFeedback);
  const [email, setEmail] = useState("");
  const [captcha, setCaptcha] = useState<{ attempt: number; token: string | null }>();
  const captureToken = useCallback((token: string | null) => setCaptcha({ token, attempt: result.attempt }), [result.attempt]);
  const captchaToken = captcha?.attempt === result.attempt ? captcha.token : null;
  const hasPassword = mode !== "forgot-password";
  const choosesPassword = mode === "signup" || mode === "reset-password";

  return <form className="profile-form" action={submit}>
    {mode !== "reset-password" && <>
      <label htmlFor="account-email">Email address</label>
      <input id="account-email" name="email" type="email" autoComplete="email" required maxLength={254}
        value={email} onChange={(event) => setEmail(event.target.value)} readOnly={pending} />
    </>}
    {hasPassword && <>
      <label htmlFor="account-password">{mode === "reset-password" ? "New password" : "Password"}</label>
      <input id="account-password" name="password" type="password"
        autoComplete={choosesPassword ? "new-password" : "current-password"} required
        minLength={choosesPassword ? 8 : undefined} maxLength={choosesPassword ? 72 : 256} readOnly={pending} />
    </>}
    {choosesPassword && <>
      <label htmlFor="account-confirm-password">Confirm password</label>
      <input id="account-confirm-password" name="confirmPassword" type="password" autoComplete="new-password"
        required minLength={8} maxLength={72} readOnly={pending} />
    </>}
    {switchingGuest && mode === "login" && <SwitchGuest />}
    {siteKey && mode !== "reset-password" && <>
      <input type="hidden" name="captchaToken" value={captchaToken ?? ""} />
      <GuestCaptcha key={result.attempt} siteKey={siteKey} onToken={captureToken} />
    </>}
    <Button type="submit" disabled={pending || Boolean(siteKey && mode !== "reset-password" && !captchaToken)}>
      {pending ? "Please wait…" : submitLabel[mode]}
    </Button>
    {result.message && <p role={result.success ? "status" : "alert"}>{result.message}</p>}
  </form>;
}

function SwitchGuest({ confirmingLink = false }: { confirmingLink?: boolean }) {
  return <label className="auth-checkbox">
    <input type="checkbox" name="switchGuest" value="yes" required />
    {confirmingLink ? "Continue with the account in this email. If it belongs to a different profile, this device will switch accounts."
      : "I want to switch accounts. I may lose access to this guest profile on this device."}
  </label>;
}

export function GoogleLogin({ switchingGuest }: { switchingGuest: boolean }) {
  const [result, submit, pending] = useActionState(startGoogleLogin, initialFeedback);
  return <form className="profile-form" action={submit}>
    {switchingGuest && <SwitchGuest />}
    <Button type="submit" variant="quiet" disabled={pending}>Continue with Google</Button>
    {result.message && <p role="alert">{result.message}</p>}
  </form>;
}

export function EmailLinkForm({ type, tokenHash, switchingGuest }: {
  type: string; tokenHash: string; switchingGuest: boolean;
}) {
  const [result, submit, pending] = useActionState(confirmEmailLink, initialFeedback);
  return <form className="profile-form" action={submit}>
    <input type="hidden" name="type" value={type} />
    <input type="hidden" name="token_hash" value={tokenHash} />
    {switchingGuest && <SwitchGuest confirmingLink />}
    <Button type="submit" disabled={pending}>{pending ? "Checking link…" : "Continue"}</Button>
    {result.message && <p role="alert">{result.message}</p>}
  </form>;
}

export function GuestUpgradeForm() {
  const [result, submit, pending] = useActionState(requestGuestUpgrade, initialFeedback);
  const [email, setEmail] = useState("");
  return <form className="profile-form" action={submit}>
    <label htmlFor="upgrade-email">Email address</label>
    <input id="upgrade-email" name="email" type="email" autoComplete="email" required maxLength={254}
      value={email} onChange={(event) => setEmail(event.target.value)} readOnly={pending} />
    <Button type="submit" disabled={pending}>{pending ? "Sending…" : "Send verification link"}</Button>
    {result.message && <p role={result.success ? "status" : "alert"}>{result.message}</p>}
  </form>;
}

export function LogoutButton() {
  const [result, submit, pending] = useActionState(logOut, initialFeedback);
  return <form action={submit}>
    <Button type="submit" variant="quiet" disabled={pending}>{pending ? "Signing out…" : "Sign out"}</Button>
    {result.message && <p role="alert">{result.message}</p>}
  </form>;
}
