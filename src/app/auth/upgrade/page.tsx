import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EmailCodeForm, GuestUpgradeForm } from "@/components/profile/account-form";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getPendingEmailCode } from "@/lib/auth/pending-code";
import { getProfileState } from "@/lib/supabase/profiles";

export const metadata: Metadata = { title: "Keep your guest progress | ScrollSensei", referrer: "no-referrer" };

export default async function GuestUpgradePage() {
  const state = await getProfileState();
  if (state.status === "guest") redirect("/auth/signup");
  if (state.status !== "ready" || !state.anonymous) redirect("/profile");
  const pending = await getPendingEmailCode();
  return <main id="main-content" className="shell profile-page auth-page" tabIndex={-1}>
    <h1>Keep your guest progress</h1>
    <Card className="profile-panel auth-panel">
      <p>Use an email address that isn’t already attached to a ScrollSensei account. Verify the address, then set a password to bring your saved lessons, answers, and notes to another device.</p>
      {pending?.type === "email_change" ? <EmailCodeForm type={pending.type} email={pending.email} switchingGuest={false} /> : <GuestUpgradeForm />}
      <ButtonLink href="/profile" variant="quiet">Back to profile</ButtonLink>
    </Card>
  </main>;
}
