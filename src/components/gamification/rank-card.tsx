"use client";

import type { CSSProperties } from "react";
import { CountUp } from "@/components/motion/count-up";
import type ranks from "@/config/ranks.json";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { RankCrest } from "./rank-crest";
import { StreakFlame } from "./streak-flame";

type Rank = (typeof ranks)[number];

type RankCardProps = {
  currentRank: Rank;
  nextRank: Rank | null;
  elo: number;
  streakDays: number;
};

export function RankCard({ currentRank, nextRank, elo, streakDays }: RankCardProps) {
  return (
    <Card as="section" className="rank-card" style={{ "--rank-color": currentRank.color } as CSSProperties} aria-labelledby="player-progress-title">
      <h2 className="section-label" id="player-progress-title" tabIndex={-1}>Player progress</h2>

      <div className="rank-summary">
        <RankCrest rank={currentRank.rank} size={72} />
        <span className="sr-only">{currentRank.rank}-Rank</span>
        <div>
          <p className="rank-name">{currentRank.title}</p>
          <p className="rank-stats">
            <span><CountUp value={elo} /> Elo</span>
            <span className="rank-streak">
              <StreakFlame lit={streakDays > 0} size={26} />
              {streakDays} day streak
            </span>
          </p>
        </div>
      </div>

      {nextRank ? (
        <>
          <div className="rank-target">
            <span>{currentRank.rank}-Rank</span>
            <span>{nextRank.rank}-Rank at {nextRank.minElo} Elo</span>
          </div>
          <Progress
            label={`Elo progress toward ${nextRank.rank}-Rank`}
            value={elo - currentRank.minElo}
            max={nextRank.minElo - currentRank.minElo}
          />
        </>
      ) : <p className="rank-target">Highest rank reached</p>}
    </Card>
  );
}
