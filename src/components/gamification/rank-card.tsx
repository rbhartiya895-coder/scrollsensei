import { Flame } from "lucide-react";
import type { CSSProperties } from "react";
import type ranks from "@/config/ranks.json";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

type Rank = (typeof ranks)[number];

type RankCardProps = {
  currentRank: Rank;
  nextRank: Rank | null;
  elo: number;
  streakDays: number;
};

export function RankCard({ currentRank, nextRank, elo, streakDays }: RankCardProps) {
  return (
    <Card as="section" className="rank-card" aria-labelledby="player-progress-title">
      <h2 className="section-label" id="player-progress-title" tabIndex={-1}>Player progress</h2>

      <div className="rank-summary">
        <span className="rank-emblem" style={{ "--rank-color": currentRank.color } as CSSProperties}>
          <span className="sr-only">Rank </span>{currentRank.rank}
        </span>
        <div>
          <p className="rank-name">{currentRank.title}</p>
          <p className="rank-stats">
            <span>{elo} Elo</span>
            <span className="rank-streak">
              <Flame size={16} className="streak-icon" aria-hidden="true" />
              {streakDays} {streakDays === 1 ? "day" : "days"} streak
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
