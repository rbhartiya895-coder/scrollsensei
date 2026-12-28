"use client";

import { useCallback, useState } from "react";
import { FlexButton } from "@/components/flex/flex-button";
import { PromotionModal } from "@/components/gamification/promotion-modal";
import { RankProgress } from "@/components/gamification/rank-progress";
import { useText } from "@/components/i18n/language-provider";
import { Burst } from "@/components/motion/burst";
import { CountUp } from "@/components/motion/count-up";
import { ButtonLink } from "@/components/ui/button";
import { getRankProgress } from "@/config/rank-progress";
import type { BlitzReward } from "@/lib/lessons/blitz";

/** `celebrate` plays the reveal for a round finished on this visit. Reopened results show at rest. */
export function BlitzRewardDetails({ reward, result, celebrate = false }: {
  reward: BlitzReward; result: { correct: number; seconds: number | null }; celebrate?: boolean;
}) {
  const text = useText().reward;
  const [settled, setSettled] = useState(false);
  const settle = useCallback(() => setSettled(true), []);
  const { currentRank } = getRankProgress(reward.totalElo);
  const promoted = getRankProgress(reward.previousElo).currentRank.rank !== currentRank.rank;

  return <div className="blitz-reward" data-celebrate={celebrate}>
    {celebrate && reward.earnedElo > 0 && <Burst pieces={16} spread={11} />}
    <h3 className="reward-total">+<CountUp value={reward.earnedElo} from={celebrate ? 0 : reward.earnedElo} delay={150} /> Elo</h3>
    <RankProgress previousElo={reward.previousElo} totalElo={reward.totalElo} play={celebrate} onSettled={settle} />
    <dl className="blitz-breakdown">
      <div><dt>{text.correct}</dt><dd>{reward.basePoints}</dd></div>
      <div><dt>{text.speed}</dt><dd>{reward.speedBonus}</dd></div>
      <div><dt>{text.perfect}</dt><dd>{reward.perfectBonus}</dd></div>
      <div><dt>{text.multiplier}</dt><dd>×{reward.multiplier.toFixed(2)}</dd></div>
    </dl>
    {promoted && <p className="promoted-line" role="status">{text.promoted(currentRank.rank)}, {currentRank.title}</p>}
    <div className="action-row">
      {result.correct > 0 && <FlexButton card={{ kind: "blitz", ...result, elo: reward.earnedElo, foxRank: currentRank.rank }} />}
      <ButtonLink href="/profile" variant="quiet">{text.view}</ButtonLink>
    </div>
    {celebrate && promoted && settled && <PromotionModal previousElo={reward.previousElo} totalElo={reward.totalElo} />}
  </div>;
}
