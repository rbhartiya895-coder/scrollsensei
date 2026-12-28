import { FlexCard } from "@/components/profile/flex-card";
import { Sparkles } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { getRankProgress } from "@/config/rank-progress";
import { isThemeUnlocked, themes } from "@/config/themes";
import type { BlitzReward } from "@/lib/lessons/blitz";

export function BlitzRewardDetails({ reward }: { reward: BlitzReward }) {
  const { currentRank: before } = getRankProgress(reward.previousElo);
  const { currentRank, nextRank } = getRankProgress(reward.totalElo);
  const unlocked = themes.filter(({ id }) =>
    isThemeUnlocked(id, currentRank.rank) && !isThemeUnlocked(id, before.rank));

  return <div className="blitz-reward">
    <h3>+{reward.earnedElo} Elo</h3>
    <dl className="blitz-breakdown">
      <div><dt>Correct answers</dt><dd>{reward.basePoints}</dd></div>
      <div><dt>Speed bonus</dt><dd>{reward.speedBonus}</dd></div>
      <div><dt>Perfect bonus</dt><dd>{reward.perfectBonus}</dd></div>
      <div><dt>Streak multiplier</dt><dd>×{reward.multiplier.toFixed(2)}</dd></div>
    </dl>
    {before.rank !== currentRank.rank && <p className="blitz-promotion">
      <Sparkles size={23} aria-hidden="true" /> <strong>Promoted to {currentRank.rank}-Rank</strong>
    </p>}
    <p>{currentRank.rank}-Rank · {currentRank.title} · {reward.totalElo} Elo</p>
    {nextRank && <>
      <p>{nextRank.minElo - reward.totalElo} Elo to {nextRank.rank}-Rank</p>
      <Progress label={`Progress toward ${nextRank.rank}-Rank`} value={reward.totalElo - currentRank.minElo}
        max={nextRank.minElo - currentRank.minElo} />
    </>}
    {unlocked.length > 0 && <p>Theme unlocked: {unlocked.map(({ name }) => name).join(", ")}</p>}
    <FlexCard result={`Blitz · +${reward.earnedElo} Elo`}/>
    <ButtonLink href="/profile" variant="quiet">View player progress</ButtonLink>
  </div>;
}
