import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AccountForm, EmailCodeForm, GoogleLogin } from "@/components/profile/account-form";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { AuthMode } from "@/lib/auth/contracts";
import { getPendingEmailCode } from "@/lib/auth/pending-code";
import { canSetPassword } from "@/lib/auth/recovery";
import { guestCaptchaSiteKey } from "@/lib/deployment";
import { getProfileAccess } from "@/lib/supabase/profiles";

export const metadata: Metadata = { title: "Account | ScrollSensei", referrer: "no-referrer" };
const heading: Record<AuthMode, string> = {
  login: "Sign in", signup: "Create an account", "forgot-password": "Reset your password", "reset-password": "Choose your password",
};

export default async function AccountPage({ params, searchParams }: {
  params: Promise<{ mode: string }>; searchParams: Promise<{ oauth?: string; notice?: string }>;
}) {
  const { mode } = await params;
  if (mode !== "login" && mode !== "signup" && mode !== "forgot-password" && mode !== "reset-password") notFound();
  const access = await getProfileAccess();
  const switchingGuest = access.status === "authenticated" && access.anonymous;
  if (access.status === "authenticated" && !access.anonymous && (mode === "login" || mode === "signup")) redirect("/profile");
  const canReset = mode !== "reset-password" ||
    (access.status === "authenticated" && await canSetPassword(access.supabase));
  const { oauth, notice } = await searchParams;
  const pending = await getPendingEmailCode();
  const awaitingCode = pending && pending.type === { signup: "email", "forgot-password": "recovery", login: null, "reset-password": null }[mode];

  return <main id="main-content" className="shell profile-page auth-page" tabIndex={-1}>
    <h1>{heading[mode]}</h1>
    <Card className="profile-panel auth-panel">
      {mode === "signup" && switchingGuest ? <>
        <p>Link an email to your guest profile to keep your progress on other devices.</p>
        <ButtonLink href="/auth/upgrade">Keep my guest progress</ButtonLink>
      </> : access.status === "unconfigured" || access.status === "unavailable" ?
        <p role="status">Account services are temporarily unavailable.</p> : !canReset ? <>
          <p>Confirm the code from your email to continue.</p>
          <ButtonLink href="/auth/forgot-password">Request a reset code</ButtonLink>
        </> : awaitingCode ? <EmailCodeForm email={pending.email} switchingGuest={switchingGuest} /> : <>
          {mode === "login" && notice === "password-set" && <p role="status">Your password is set. Sign in with it on any device.</p>}
          {mode === "signup" && <p>We’ll email you a code. Then you choose a password to use your profile and saved lessons on any device.</p>}
          {mode === "login" && oauth === "failed" && <p role="alert">Google sign-in could not finish. Try again or sign in with email.</p>}
          <AccountForm key={mode} mode={mode} siteKey={guestCaptchaSiteKey()} switchingGuest={switchingGuest} />
          {mode === "login" && process.env.ENABLE_GOOGLE_AUTH === "true" && <GoogleLogin switchingGuest={switchingGuest} />}
        </>}
      <nav className="auth-links" aria-label="Account options">
        {mode !== "login" && <ButtonLink variant="quiet" href="/auth/login">Sign in</ButtonLink>}
        {mode === "login" && <>
          <ButtonLink variant="quiet" href="/auth/signup">Create an account</ButtonLink>
          <ButtonLink variant="quiet" href="/auth/forgot-password">Forgot password</ButtonLink>
        </>}
        <ButtonLink variant="quiet" href="/demo">Try the free demo</ButtonLink>
      </nav>
    </Card>
  </main>;
}
