import type { Metadata } from "next";
import { EmailLinkForm } from "@/components/profile/account-form";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { emailLink } from "@/lib/auth/contracts";
import { getProfileAccess } from "@/lib/supabase/profiles";

export const metadata: Metadata = { title: "Confirm email | ScrollSensei", referrer: "no-referrer" };

export default async function ConfirmEmailPage({ searchParams }: {
  searchParams: Promise<{ type?: string; token_hash?: string }>;
}) {
  const link = emailLink.safeParse(await searchParams);
  const access = await getProfileAccess();
  const switchingGuest = access.status === "authenticated" && access.anonymous;
  return <main id="main-content" className="shell profile-page auth-page" tabIndex={-1}>
    <h1>{link.data?.type === "recovery" ? "Confirm password reset" : "Confirm your email"}</h1>
    <Card className="profile-panel auth-panel">
      {link.success ? <EmailLinkForm type={link.data.type} tokenHash={link.data.token_hash} switchingGuest={switchingGuest} /> :
        <p role="alert">This link is invalid. Open the full link from your email.</p>}
      <ButtonLink href="/auth/login" variant="quiet">Back to sign in</ButtonLink>
    </Card>
  </main>;
}
