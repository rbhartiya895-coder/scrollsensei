"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { RankCrest } from "@/components/gamification/rank-crest";
import { StreakFlame } from "@/components/gamification/streak-flame";
import { useLanguage, useText } from "@/components/i18n/language-provider";
import { useProfile } from "@/components/profile/profile-provider";
import { ThemePreviewNotice } from "@/components/theme/theme-selector";
import { getRankProgress } from "@/config/rank-progress";
import { interfaceLanguages } from "@/config/ui-text";
import { dailyProgress } from "@/lib/progression/daily";
import { BrandMark } from "./brand-mark";
import { Navigation } from "./navigation";

export function Header() {
  const { state } = useProfile();
  const { language, setLanguage } = useLanguage();
  const text = useText().header;
  const profile = state.status === "ready" ? state.profile : null;
  // Guests and signed-out visitors have no saved progress, which is exactly E-Rank with zero Elo.
  const elo = profile?.elo ?? 0;
  const streak = profile ? dailyProgress(profile, new Date()).streak : 0;
  const { currentRank } = getRankProgress(elo);

  return (
    <header className="site-header" lang={language}>
      <a className="skip-link" href="#main-content">{text.skip}</a>
      <div className="shell header-inner">
        <Link className="brand" href="/" prefetch={false} lang="en">
          <BrandMark />
          <span>Scroll<span className="brand-accent">Sensei</span></span>
        </Link>

        <Navigation />

        <div className="header-stats" data-tour="streak">
          <p className="stat" style={{ "--rank-color": currentRank.color } as CSSProperties}>
            <RankCrest rank={currentRank.rank} size={28} />
            <span aria-hidden="true">{elo}</span><span className="sr-only">{text.rank(currentRank.rank, elo)}</span>
          </p>
          <p className="stat">
            <StreakFlame lit={streak > 0} size={18} />
            <span aria-hidden="true">{streak}</span><span className="sr-only">{text.streak(streak)}</span>
          </p>
          <button type="button" className="language-toggle" aria-label={text.language} onClick={() => setLanguage(language === "en" ? "hi" : "en")}>
            <span aria-hidden="true">{interfaceLanguages.map((code) => <i key={code} data-on={language === code}>{code === "en" ? "EN" : "हि"}</i>)}</span>
          </button>
        </div>
      </div>
      <ThemePreviewNotice />
    </header>
  );
}
