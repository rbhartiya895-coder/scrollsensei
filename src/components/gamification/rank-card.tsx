import { Flame } from "lucide-react";
import type { CSSProperties } from "react";
import type ranks from "@/config/ranks.json";

type Rank = (typeof ranks)[number];

type RankCardProps = {
  currentRank: Rank;
  nextRank: Rank;
  elo: number;
  streakDays: number;
};

export function RankCard({ currentRank, nextRank, elo, streakDays }: RankCardProps) {
  return (
    <section className="panel rank-card" aria-labelledby="progress-title">
      <h2 className="section-label" id="progress-title">Player progress</h2>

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
              {streakDays} days
            </span>
          </p>
        </div>
      </div>

      <div className="rank-target">
        <span>{currentRank.rank}-Rank</span>
        <span>{nextRank.rank}-Rank at {nextRank.minElo} Elo</span>
      </div>
      <progress className="rank-meter" aria-label={`Elo progress toward ${nextRank.rank}-Rank`} value={elo} max={nextRank.minElo} />
    </section>
  );
}
