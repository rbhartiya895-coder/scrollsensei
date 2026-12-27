import assert from "node:assert/strict";
import test from "node:test";
import { getRankProgress } from "../src/config/rank-progress";
import { isThemeUnlocked } from "../src/config/themes";

test("rank boundaries and theme unlocks match the approved ladder", () => {
  const cases = [
    [0, "E"], [149, "E"], [150, "D"], [399, "D"], [400, "C"], [799, "C"],
    [800, "B"], [1299, "B"], [1300, "A"], [1899, "A"], [1900, "S"], [10000, "S"],
  ] as const;
  for (const [elo, rank] of cases) assert.equal(getRankProgress(elo).currentRank.rank, rank);
  assert.equal(getRankProgress(1900).nextRank, null);
  for (const [theme, threshold] of [["ink-manga", 150], ["shadow-hunter", 800]] as const) {
    assert.equal(isThemeUnlocked(theme, getRankProgress(threshold - 1).currentRank.rank), false);
    assert.equal(isThemeUnlocked(theme, getRankProgress(threshold).currentRank.rank), true);
  }
});
