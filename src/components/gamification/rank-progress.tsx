"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { useText } from "@/components/i18n/language-provider";
import { CountUp } from "@/components/motion/count-up";
import { Progress } from "@/components/ui/progress";
import { getRankProgress } from "@/config/rank-progress";
import { RankCrest } from "./rank-crest";

type Stage = "before" | "filling" | "settled";

/** Moves the player's bar from the old Elo to the new one. On a promotion the old rank fills up first. */
export function RankProgress({ previousElo, totalElo, play, onSettled }: {
  previousElo: number; totalElo: number; play: boolean; onSettled?: () => void;
}) {
  const text = useText().reward;
  const { currentRank: before, nextRank: target } = getRankProgress(previousElo);
  const { currentRank, nextRank } = getRankProgress(totalElo);
  const promoted = before.rank !== currentRank.rank;
  const [stage, setStage] = useState<Stage>(play ? "before" : "settled");

  useEffect(() => {
    if (!play) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timers = [
      window.setTimeout(() => setStage(still ? "settled" : "filling"), still ? 0 : 500),
      window.setTimeout(() => { setStage("settled"); onSettled?.(); }, still ? 0 : 1300),
    ];
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [play, onSettled]);

  const settled = stage === "settled" || (!promoted && stage === "filling");
  const rank = settled || !promoted ? currentRank : before;
  const goal = settled || !promoted ? nextRank : target;
  const elo = stage === "before" ? previousElo : settled ? totalElo : target!.minElo;

  return <div className="rank-progress" style={{ "--rank-color": rank.color } as CSSProperties}>
    <RankCrest rank={rank.rank} size={64} />
    <div>
      <p className="rank-name">{rank.title}</p>
      <p className="rank-elo"><strong><CountUp value={elo} /> Elo</strong><span>{goal ? text.toGo(goal.minElo - elo, goal.rank) : text.top}</span></p>
      {goal && <Progress key={goal.rank} label={`${text.progress}: ${goal.rank}`} value={elo - rank.minElo} max={goal.minElo - rank.minElo} />}
    </div>
  </div>;
}
