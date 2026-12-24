import type { Metadata } from "next";
import { ProfileCard } from "@/components/profile/profile-card";

export const metadata: Metadata = { title: "Player profile | ScrollSensei" };

export default function ProfilePage() {
  return (
    <main className="shell profile-page" id="main-content" tabIndex={-1}>
      <h1>Player profile</h1>
      <ProfileCard />
    </main>
  );
}
