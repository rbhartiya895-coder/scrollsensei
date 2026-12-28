import assert from "node:assert/strict";
import test from "node:test";
import { dailyProgress, learningDay } from "../src/lib/progression/daily";
import { getRankProgress } from "../src/config/rank-progress";
import { profileUpdateSchema } from "../src/lib/schemas/profile";
import { defaultTheme, isThemeUnlocked } from "../src/config/themes";

test("rank boundaries and theme unlocks match the approved ladder", () => {
  const cases = [
    [0, "E"], [149, "E"], [150, "D"], [399, "D"], [400, "C"], [799, "C"],
    [800, "B"], [1299, "B"], [1300, "A"], [1899, "A"], [1900, "S"], [10000, "S"],
  ] as const;
  for (const [elo, rank] of cases) assert.equal(getRankProgress(elo).currentRank.rank, rank);
  assert.equal(getRankProgress(1900).nextRank, null);
  for (const [theme, threshold] of [["ink-manga", 150], ["shadow-hunter", 800], ["system", 1300]] as const) {
    assert.equal(isThemeUnlocked(theme, getRankProgress(threshold - 1).currentRank.rank), false);
    assert.equal(isThemeUnlocked(theme, getRankProgress(threshold).currentRank.rank), true);
  }
});

test("System is a ranked theme with a 1300 Elo unlock and Shonen Flame stays the default", () => {
  assert.equal(defaultTheme, "shonen-flame");
  assert.equal(isThemeUnlocked("system", getRankProgress(1299).currentRank.rank), false);
  assert.equal(isThemeUnlocked("system", getRankProgress(1300).currentRank.rank), true);
  assert.equal(isThemeUnlocked("unknown-theme", "S"), false);
  assert.deepEqual(profileUpdateSchema.parse({ selected_theme: "system" }), { selected_theme: "system" });
  assert.equal(profileUpdateSchema.safeParse({ selected_theme: "unknown-theme" }).success, false);
});

test("daily status and displayed streak roll over at midnight in Kolkata", () => {
  const player = {
    last_learning_date: "2026-12-01", streak_days: 3, longest_streak: 3, streak_shields: 1, perfect_blitz: false,
  };
  const before = new Date("2026-12-01T18:29:59.999Z");
  const after = new Date("2026-12-01T18:30:00.000Z");
  assert.equal(learningDay(before), "2026-12-01");
  assert.equal(learningDay(after), "2026-12-02");
  assert.equal(dailyProgress(player, before).done, true);
  assert.equal(dailyProgress(player, after).done, false);
  assert.equal(dailyProgress(player, new Date("2026-12-02T18:30:00.000Z")).streak, 3);
  assert.equal(dailyProgress(player, new Date("2026-12-03T18:30:00.000Z")).streak, 0);
  assert.deepEqual(dailyProgress(player, after).achievements.map(({ earned }) => earned), [true, true, false]);
});
