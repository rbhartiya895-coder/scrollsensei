import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/profile/logout-button";
import { AccountOnboarding } from "@/components/profile/account-onboarding";
import { Card } from "@/components/ui/card";
import { getProfileState } from "@/lib/supabase/profiles";

export const metadata: Metadata = { title: "Set up your profile | ScrollSensei" };

export default async function OnboardingPage() {
  const state = await getProfileState();
  if (state.status === "guest") redirect("/auth/login");
  // New players land on Home, where the app tour starts.
  if (state.status === "ready") redirect("/");
  if (state.status === "pending") redirect("/profile");
  return <main id="main-content" className="shell profile-page auth-page" tabIndex={-1}>
    <h1>Set up your player profile</h1>
    <Card className="profile-panel auth-panel">
      {state.status === "onboarding" ? <>
        <AccountOnboarding draft={state.draft} />
        <LogoutButton />
      </> : <p role="alert">Profile setup is temporarily unavailable. Reload to try again.</p>}
    </Card>
  </main>;
}
