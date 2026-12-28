/** Streak flame drawn in three poses and flipped "on twos" like hand-drawn animation. */
export function StreakFlame({ lit, size = 40 }: { lit: boolean; size?: number }) {
  return <span className="streak-flame" data-lit={lit} style={{ width: size, height: size * 1.15 }} aria-hidden="true">
    <svg viewBox="0 0 48 56" strokeLinejoin="round">
      <g className="flame-outer" stroke="#111111" strokeWidth="3.5">
        <path d="M25 3c3 9 16 14 17 29 1 12-7 21-18 21S5 45 6 33c1-8 6-11 7-18 4 2 6 5 7 9 4-6 6-12 5-21z" />
        <path d="M22 3c6 8 18 15 20 28 1 13-7 22-18 22S6 46 6 34c0-9 4-12 5-19 5 2 7 6 8 10 4-7 5-13 3-22z" />
        <path d="M28 4c0 9 13 15 14 28 1 12-8 21-18 21S5 44 6 32c1-7 7-10 9-16 3 2 5 5 5 9 5-5 8-12 8-21z" />
      </g>
      <g className="flame-inner">
        <path d="M24 28c2 5 8 7 8 14 0 6-4 9-8 9s-9-3-8-9c0-5 6-7 8-14z" />
        <path d="M22 27c3 5 10 8 10 15 0 6-4 9-8 9s-8-3-8-9c0-6 5-8 6-15z" />
        <path d="M26 28c1 5 6 7 6 14 0 6-3 9-8 9s-8-4-8-9c1-6 8-7 10-14z" />
      </g>
    </svg>
    <i /><i /><i />
  </span>;
}
