"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { Burst } from "@/components/motion/burst";
import { CountUp } from "@/components/motion/count-up";
import { FlexCard } from "@/components/profile/flex-card";
import { SenseiCompanion } from "@/components/sensei/sensei-companion";
import { ButtonLink } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { getRankProgress } from "@/config/rank-progress";
import { isThemeUnlocked, themes } from "@/config/themes";
import type { BlitzReward } from "@/lib/lessons/blitz";

type Stage = "before" | "filling" | "settled";

/** `celebrate` plays the reveal for a round finished on this visit. Reopened results show at rest. */
export function BlitzRewardDetails({ reward, celebrate = false }: { reward: BlitzReward; celebrate?: boolean }) {
  const { currentRank: before, nextRank: target } = getRankProgress(reward.previousElo);
  const { currentRank, nextRank } = getRankProgress(reward.totalElo);
  const promoted = before.rank !== currentRank.rank;
  const unlocked = themes.filter(({ id }) =>
    isThemeUnlocked(id, currentRank.rank) && !isThemeUnlocked(id, before.rank));
  const [stage, setStage] = useState<Stage>(celebrate ? "before" : "settled");

  useEffect(() => {
    if (!celebrate) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timers = still ? [window.setTimeout(() => setStage("settled"), 0)] : [
      window.setTimeout(() => setStage("filling"), 900),
      window.setTimeout(() => setStage("settled"), 1900),
    ];
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [celebrate]);

  // On a promotion the old rank's bar fills completely, then the new rank's bar takes over.
  const settled = stage === "settled" || !promoted;
  const shown = settled ? currentRank : before;
  const goal = settled ? nextRank : target;
  const shownElo = settled ? reward.totalElo : reward.previousElo;
  const elo = stage === "before" ? reward.previousElo : settled ? reward.totalElo : target!.minElo;

  return <div className="blitz-reward" data-celebrate={celebrate} data-stage={stage}>
    {celebrate && reward.earnedElo > 0 && <Burst pieces={24} spread={12} />}
    <h3 className="reward-total">+<CountUp value={reward.earnedElo} play={celebrate} delay={250} /> Elo</h3>
    <dl className="blitz-breakdown">
      <div><dt>Correct answers</dt><dd>{reward.basePoints}</dd></div>
      <div><dt>Speed bonus</dt><dd>{reward.speedBonus}</dd></div>
      <div><dt>Perfect bonus</dt><dd>{reward.perfectBonus}</dd></div>
      <div><dt>Streak multiplier</dt><dd>×{reward.multiplier.toFixed(2)}</dd></div>
    </dl>
    <div className="reward-rank">
      <span key={shown.rank} className="rank-emblem" aria-hidden="true" style={{ "--rank-color": shown.color } as CSSProperties}>{shown.rank}</span>
      <div>
        <p><strong>{shown.rank}-Rank · {shown.title}</strong> · {shownElo} Elo</p>
        {goal && <p>{goal.minElo - shownElo} Elo to {goal.rank}-Rank</p>}
      </div>
    </div>
    {goal && <Progress key={goal.rank} className="reward-meter" label={`Progress toward ${goal.rank}-Rank`}
      value={elo - shown.minElo} max={goal.minElo - shown.minElo} />}
    <div role="status" className="reward-status">
      {promoted && settled && stage === "settled" && <div className="rank-up" style={{ "--rank-color": currentRank.color } as CSSProperties}>
        {celebrate && <Burst pieces={36} spread={15} />}
        <span className="rank-up-emblem" aria-hidden="true">{currentRank.rank}</span>
        <div>
          <p className="rank-up-title">Promoted to <span>{currentRank.rank}-Rank</span></p>
          <p>{currentRank.title}</p>
          {unlocked.length > 0 && <p>Theme unlocked: {unlocked.map(({ name }) => name).join(", ")}</p>}
        </div>
        <SenseiCompanion mood="hype" />
      </div>}
    </div>
    <FlexCard result={`Blitz · +${reward.earnedElo} Elo`}/>
    <ButtonLink href="/profile" variant="quiet">View player progress</ButtonLink>
  </div>;
}
