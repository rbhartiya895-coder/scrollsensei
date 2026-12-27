"use client";

import { BookOpen, Flame } from "lucide-react";
import { useProfile } from "@/components/profile/profile-provider";
import { ThemePreviewNotice, ThemeSelector } from "@/components/theme/theme-selector";
import { Badge } from "@/components/ui/badge";
import { getRankProgress } from "@/config/rank-progress";
import { Navigation } from "./navigation";

export function Header() {
  const { state } = useProfile();
  const profile = state.status === "ready" ? state.profile : null;
  const status = state.status === "onboarding" ? "Setup required" :
    state.status === "unavailable" || state.status === "unconfigured" ? "Profile unavailable" : "Guest";
  const rank = profile ? getRankProgress(profile.elo).currentRank.rank : null;

  return (
    <header className="site-header">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <div className="shell header-inner">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <BookOpen size={21} strokeWidth={2.6} />
          </span>
          <span>Scroll<span className="brand-accent">Sensei</span></span>
        </div>

        <Navigation />

        <ul className="header-stats" aria-label="Player status">
          {profile ? (
            <>
              <li><Badge>{rank}-Rank</Badge></li>
              <li>
                <Badge>
                  <Flame className="streak-icon" size={17} aria-hidden="true" />
                  <span aria-label={`${profile.streak_days} day streak`}>{profile.streak_days}d streak</span>
                </Badge>
              </li>
            </>
          ) : <li><Badge>{status}</Badge></li>}
        </ul>

        <div className="header-theme"><ThemeSelector /></div>
      </div>
      <ThemePreviewNotice />
    </header>
  );
}
