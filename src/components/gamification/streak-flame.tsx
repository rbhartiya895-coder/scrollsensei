export function StreakFlame({ lit, size = 24 }: { lit: boolean; size?: number }) {
  return <span className="streak-flame" data-lit={lit} style={{ width: size, height: size * 1.15 }} aria-hidden="true">
    <svg viewBox="0 0 48 56">
      <path className="flame-outer" d="M25 3c3 9 16 14 17 29 1 12-7 21-18 21S5 45 6 33c1-8 6-11 7-18 4 2 6 5 7 9 4-6 6-12 5-21z" />
      <path className="flame-inner" d="M24 28c2 5 8 7 8 14 0 6-4 9-8 9s-9-3-8-9c0-5 6-7 8-14z" />
    </svg>
  </span>;
}
