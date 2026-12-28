import ranks from "./ranks.json";

export const themes = [
  { id: "shonen-flame", name: "Shonen Flame", unlockRank: "E" },
  { id: "ink-manga", name: "Ink Manga", unlockRank: "D" },
  { id: "shadow-hunter", name: "Shadow Hunter", unlockRank: "B" },
  { id: "system", name: "System", unlockRank: "A" },
] as const;

export type ThemeId = (typeof themes)[number]["id"];

export const defaultTheme = themes[0].id;

export function isThemeUnlocked(id: string | null, playerRank: string): id is ThemeId {
  const theme = themes.find((entry) => entry.id === id);
  if (!theme) return false;

  const playerIndex = ranks.findIndex(({ rank }) => rank === playerRank);
  const unlockIndex = ranks.findIndex(({ rank }) => rank === theme.unlockRank);
  return unlockIndex >= 0 && playerIndex >= unlockIndex;
}
