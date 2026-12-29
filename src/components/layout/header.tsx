"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { RankCrest } from "@/components/gamification/rank-crest";
import { StreakFlame } from "@/components/gamification/streak-flame";
import { useLanguage, useText } from "@/components/i18n/language-provider";
import { useProfile } from "@/components/profile/profile-provider";
import { ThemePreviewNotice } from "@/components/theme/theme-selector";
import { getRankProgress } from "@/config/rank-progress";
import { dailyProgress } from "@/lib/progression/daily";
import { AppMenu } from "./app-menu";
import { BrandMark } from "./brand-mark";

export function Header({ canMake }: { canMake: boolean }) {
  const { state } = useProfile();
  const { language } = useLanguage();
  const text = useText().header;
  const profile = state.status === "ready" ? state.profile : null;
  // Guests and signed-out visitors have no saved progress, which is exactly E-Rank with zero Elo.
  const elo = profile?.elo ?? 0;
  const streak = profile ? dailyProgress(profile, new Date()).streak : 0;
  const { currentRank } = getRankProgress(elo);

  return <>
    <header className="site-header" lang={language}>
      <a className="skip-link" href="#main-content">{text.skip}</a>
      <div className="shell header-inner">
        <Link className="brand" href="/" prefetch={false} lang="en">
          <BrandMark />
          <span>Scroll<span className="brand-accent">Sensei</span></span>
        </Link>

        <div className="header-stats">
          <p className="stat" style={{ "--rank-color": currentRank.color } as CSSProperties}>
            <RankCrest rank={currentRank.rank} size={28} />
            <span aria-hidden="true">{elo}</span><span className="sr-only">{text.rank(currentRank.rank, elo)}</span>
          </p>
          <p className="stat" data-tour="streak">
            <StreakFlame lit={streak > 0} size={18} />
            <span aria-hidden="true">{streak}</span><span className="sr-only">{text.streak(streak)}</span>
          </p>
          <AppMenu canMake={canMake} />
        </div>
      </div>
    </header>
    <ThemePreviewNotice />
  </>;
}
