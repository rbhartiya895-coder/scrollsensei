/** Only saved results go on a card. Leave a value out rather than estimate it.
    `foxRank` picks the fox's form when the result changed the rank. Otherwise the player's saved rank does. */
export type FlexCardData =
  | { kind: "rank"; rank: string; title: string; elo: number; promoted: boolean; theme?: string }
  | { kind: "duel"; score: number; otherScore: number; elo: number; foxRank?: string }
  /** `elo` is null for the public demo round. */
  | { kind: "blitz"; correct: number; seconds: number | null; elo: number | null; foxRank?: string }
  | { kind: "streak"; days: number; shields: number; longest: number; foxRank?: string };
