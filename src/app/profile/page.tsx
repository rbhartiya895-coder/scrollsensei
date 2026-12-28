import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ProfileAccountActions, ProfileCard } from "@/components/profile/profile-card";
import { ThemeSelector } from "@/components/theme/theme-selector";
import { getProfileState } from "@/lib/supabase/profiles";

export const metadata: Metadata = { title: "Player profile | ScrollSensei" };

export default async function ProfilePage() {
  if ((await getProfileState()).status === "onboarding") redirect("/onboarding");
  return (
    <main className="shell profile-page" id="main-content" tabIndex={-1}>
      <div className="profile-heading"><h1>Player profile</h1><ThemeSelector /></div>
      <ProfileCard />
      <ProfileAccountActions />
    </main>
  );
}
