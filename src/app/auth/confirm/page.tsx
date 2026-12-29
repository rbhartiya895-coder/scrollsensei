import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "Use your email code | ScrollSensei", referrer: "no-referrer" };

/** Emails used to carry a link to this page. It never signs anyone in. */
export default function RetiredEmailLinkPage() {
  return <main id="main-content" className="shell profile-page auth-page" tabIndex={-1}>
    <h1>We use codes now</h1>
    <Card className="profile-panel auth-panel">
      <p>This email link no longer works. Request a new email and type its code on the device where you started.</p>
      <nav className="auth-links" aria-label="Account options">
        <ButtonLink href="/auth/signup">Create an account</ButtonLink>
        <ButtonLink href="/auth/forgot-password" variant="quiet">Reset my password</ButtonLink>
        <ButtonLink href="/auth/login" variant="quiet">Sign in</ButtonLink>
      </nav>
    </Card>
  </main>;
}
