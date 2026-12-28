/** Only saved results go on a card. Leave a value out rather than estimate it. */
export type FlexCardData =
  | { kind: "rank"; rank: string; title: string; elo: number; promoted: boolean; theme?: string }
  | { kind: "duel"; score: number; otherScore: number; elo: number }
  /** `elo` is null for the public demo round. */
  | { kind: "blitz"; correct: number; seconds: number | null; elo: number | null }
  | { kind: "streak"; days: number; shields: number; longest: number };
