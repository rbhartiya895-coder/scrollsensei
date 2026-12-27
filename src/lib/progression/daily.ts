import type { Profile } from "@/lib/schemas/profile";

const calendar = new Intl.DateTimeFormat("en", {
  timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
});

export function learningDay(instant: Date) {
  const parts = calendar.formatToParts(instant);
  return ["year", "month", "day"].map((part) => parts.find(({ type }) => type === part)?.value).join("-");
}

type DailyProfile = Pick<Profile, "last_learning_date" | "streak_days" | "longest_streak" | "streak_shields" | "perfect_blitz">;

export function dailyProgress(profile: DailyProfile, now: Date) {
  const today = learningDay(now);
  const last = profile.last_learning_date;
  const daysSince = last ? (Date.parse(today) - Date.parse(last)) / 86_400_000 : Infinity;
  return {
    done: daysSince === 0,
    streak: daysSince >= 0 && daysSince <= profile.streak_shields + 1 ? profile.streak_days : 0,
    achievements: [
      { name: "First Chapter", description: "Complete a qualifying activity.", earned: Boolean(last) },
      { name: "Three-Day Reader", description: "Reach a three-day streak.", earned: profile.longest_streak >= 3 },
      { name: "Perfect Blitz", description: "Get all five answers right and finish before time runs out.", earned: profile.perfect_blitz },
    ],
  };
}
