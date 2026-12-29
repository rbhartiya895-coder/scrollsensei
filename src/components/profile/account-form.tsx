"use client";

import { useActionState, useCallback, useState } from "react";
import { logOut, requestGuestUpgrade, restartEmailCode, startGoogleLogin, submitAccountForm, verifyEmailCode } from "@/app/auth/actions";
import { Button, ButtonLink } from "@/components/ui/button";
import type { AuthFeedback, AuthMode, EmailCodeType } from "@/lib/auth/contracts";
import { GuestCaptcha } from "./guest-captcha";

const initialFeedback: AuthFeedback = { message: "", attempt: 0 };
const submitLabel: Record<AuthMode, string> = {
  login: "Sign in", signup: "Send my code", "forgot-password": "Send reset code", "reset-password": "Set password",
};

export function AccountForm({ mode, siteKey, switchingGuest }: {
  mode: AuthMode; siteKey: string | null; switchingGuest: boolean;
}) {
  const [result, submit, pending] = useActionState(submitAccountForm.bind(null, mode), initialFeedback);
  const [email, setEmail] = useState("");
  const [captcha, setCaptcha] = useState<{ attempt: number; token: string | null }>();
  const captureToken = useCallback((token: string | null) => setCaptcha({ token, attempt: result.attempt }), [result.attempt]);
  const captchaToken = captcha?.attempt === result.attempt ? captcha.token : null;
  const hasPassword = mode === "login" || mode === "reset-password";
  const choosesPassword = mode === "reset-password";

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

function SwitchGuest({ confirmingEmail = false }: { confirmingEmail?: boolean }) {
  return <label className="auth-checkbox">
    <input type="checkbox" name="switchGuest" value="yes" required />
    {confirmingEmail ? "Continue with the account in this email. If it belongs to a different profile, this device will switch accounts."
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

// Shown to everyone in the same words, so it never reveals whether an address has an account.
const noCodeHelp: Record<EmailCodeType, { text: string; links: { href: string; label: string }[] }> = {
  email: { text: "This email may already have an account, and then we don’t send a sign-up code.",
    links: [{ href: "/auth/login", label: "Sign in" }, { href: "/auth/forgot-password", label: "Reset password" }] },
  recovery: { text: "There may be no account with this email.", links: [{ href: "/auth/signup", label: "Create an account" }] },
  email_change: { text: "This email may already belong to another account. Try a different one.", links: [] },
};

export function EmailCodeForm({ type, email, switchingGuest }: { type: EmailCodeType; email: string; switchingGuest: boolean }) {
  const [result, submit, pending] = useActionState(verifyEmailCode, initialFeedback);
  return <>
    <form className="profile-form" action={submit}>
      <p role="status">If <strong>{email}</strong> can be used here, we’ve emailed it a code. It can take a minute.</p>
      <label htmlFor="email-code">Code from your email</label>
      <input id="email-code" name="code" className="email-code" inputMode="numeric" autoComplete="one-time-code" required maxLength={14} autoFocus readOnly={pending}
        aria-invalid={Boolean(result.message)} aria-describedby={result.message ? "email-code-error" : undefined} />
      {switchingGuest && <SwitchGuest confirmingEmail />}
      <Button type="submit" className="cta" disabled={pending}>{pending ? "Checking code…" : "Confirm code"}</Button>
      {result.message && <p id="email-code-error" role="alert">{result.message}</p>}
    </form>
    <div className="no-code">
      <p><strong>No code yet?</strong> Check spam. {noCodeHelp[type].text}</p>
      <div className="action-row">
        {noCodeHelp[type].links.map(({ href, label }) => <ButtonLink key={href} href={href} variant="quiet">{label}</ButtonLink>)}
        <form action={restartEmailCode}><Button type="submit" variant="quiet">Send again or change email</Button></form>
      </div>
    </div>
  </>;
}

export function GuestUpgradeForm() {
  const [result, submit, pending] = useActionState(requestGuestUpgrade, initialFeedback);
  const [email, setEmail] = useState("");
  return <form className="profile-form" action={submit}>
    <label htmlFor="upgrade-email">Email address</label>
    <input id="upgrade-email" name="email" type="email" autoComplete="email" required maxLength={254}
      value={email} onChange={(event) => setEmail(event.target.value)} readOnly={pending} />
    <Button type="submit" disabled={pending}>{pending ? "Sending…" : "Send code"}</Button>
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
