import ranks from "./ranks.json";

export function getRankProgress(elo: number) {
  const currentIndex = ranks.findIndex(({ minElo, maxElo }) => elo >= minElo && (maxElo === null || elo <= maxElo));
  return {
    currentRank: ranks[currentIndex] ?? ranks[0],
    nextRank: ranks[currentIndex + 1] ?? null,
  };
}
