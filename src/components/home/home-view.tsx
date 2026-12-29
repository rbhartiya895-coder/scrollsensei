"use client";

import { BookOpen, Check, ChevronRight, Headphones, Rocket, Swords, Zap } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import habits from "@/assets/chapter-habits.webp";
import focus from "@/assets/chapter-focus.webp";
import resilience from "@/assets/chapter-resilience.webp";
import { RankCrest } from "@/components/gamification/rank-crest";
import { HindiWalkthrough } from "@/components/home/hindi-walkthrough";
import { useLanguage, useText } from "@/components/i18n/language-provider";
import { ChapterCard } from "@/components/learning/chapter-card";
import { useProfile } from "@/components/profile/profile-provider";
import { SenseiMascot } from "@/components/sensei/sensei-mascot";
import { AppTour } from "@/components/tour/app-tour";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { getRankProgress } from "@/config/rank-progress";
import { dailyProgress } from "@/lib/progression/daily";

const upcoming = [
  { title: "The Power of Small Habits", illustration: habits },
  { title: "The Science of Focus", illustration: focus },
  { title: "The Art of Resilience", illustration: resilience },
];

function PlayerPass() {
  const text = useText().home;
  const { state } = useProfile();
  const profile = state.status === "ready" ? state.profile : null;
  const elo = profile?.elo ?? 0;
  const { currentRank, nextRank } = getRankProgress(elo);
  return <section data-tour="rank" className="player-pass" style={{ "--rank-color": currentRank.color } as CSSProperties}>
    <RankCrest rank={currentRank.rank} size={36} />
    <div>
      <p><strong>{currentRank.rank}-Rank</strong> <span>{!profile ? text.guestPass : nextRank ? text.toNext(nextRank.minElo - elo, nextRank.rank) : text.topRank}</span></p>
      {profile && nextRank && <Progress label={text.toNext(nextRank.minElo - elo, nextRank.rank)} value={elo - currentRank.minElo} max={nextRank.minElo - currentRank.minElo} />}
    </div>
    {!profile ? <ButtonLink href="/auth/login" variant="quiet">{text.signIn}</ButtonLink> :
      state.status === "ready" && state.anonymous && <ButtonLink href="/auth/upgrade" variant="quiet">{text.keepProgress}</ButtonLink>}
  </section>;
}

export function HomeView({ lesson, maker }: { lesson: { id: string; title: string; answered: number } | null; maker: ReactNode }) {
  const { language } = useLanguage();
  const text = useText().home;
  const { state } = useProfile();
  const player = state.status === "ready";
  const account = player && !state.anonymous;
  const done = player && dailyProgress(state.profile, new Date()).done;

  const missionHref = lesson ? `/lessons/${lesson.id}` : "/demo";

  return <div className="home" data-maker={Boolean(maker)} lang={language}>
    <section className="hero" aria-labelledby="hero-title">
      <h1 id="hero-title"><span>{text.headline[0]}</span> <span>{text.headline[1]}</span></h1>
      <div className="hero-lead">
        <p>{maker ? text.makerTagline : text.tagline}</p>
        <AppTour missionHref={missionHref} />
      </div>
      <SenseiMascot />
    </section>

    {maker}

    <Card as="section" className="mission" data-tour="mission" aria-labelledby="mission-title">
      <h2 className="section-label" id="mission-title">{text.mission}</h2>
      <p className="mission-title">{lesson?.title ?? text.demoTitle}</p>
      <ul className="mission-steps">
        <li><Headphones size={19} aria-hidden="true" /> {text.steps[0]}</li>
        <li><Zap size={19} aria-hidden="true" /> {lesson?.answered ? text.answered(lesson.answered) : text.steps[1]}</li>
      </ul>
      {done && <p className="mission-done"><Check size={19} aria-hidden="true" /> {text.done}</p>}
      <ButtonLink className="cta" href={missionHref}>
        {done ? text.again : lesson?.answered ? text.resume : text.start} <ChevronRight size={20} aria-hidden="true" />
      </ButtonLink>
    </Card>

    <HindiWalkthrough />

    <PlayerPass />

    <section aria-labelledby="modes-title">
      <h2 id="modes-title">{text.modes}</h2>
      <ul className="mode-list">
        {[
          { tour: "learn", copy: text.learn, icon: BookOpen, href: "/demo", tone: "#00e5ff" },
          { tour: "blitz", copy: text.blitz, icon: Zap, href: player ? "/library" : "/demo/blitz", tone: "#ff6b1a", tag: player ? undefined : text.demoRound },
          { tour: "duel", copy: text.duel, icon: Swords, href: account ? "/library" : player ? "/auth/upgrade" : "/auth/login", tone: "#8b5cf6", tag: account ? undefined : text.signInTag },
        ].map(({ tour, copy, icon: Icon, href, tone, tag }) => <li key={copy[0]} data-tour={tour}>
          <ButtonLink variant="quiet" className="mode-card" href={href} style={{ "--tone": tone } as CSSProperties}>
            <span className="mode-icon"><Icon size={24} aria-hidden="true" /></span>
            <span className="mode-copy"><strong>{copy[0]}</strong><span>{copy[1]}</span></span>
            {tag && <span className="mode-tag">{tag}</span>}
            <ChevronRight size={20} aria-hidden="true" />
          </ButtonLink>
        </li>)}
      </ul>
    </section>

    <details className="roadmap">
      <summary><Rocket size={17} aria-hidden="true" /> {text.roadmap}</summary>
      <ul className="chapter-list">{upcoming.map((chapter) => <li key={chapter.title}><ChapterCard {...chapter} note={text.soon} /></li>)}</ul>
    </details>
  </div>;
}
