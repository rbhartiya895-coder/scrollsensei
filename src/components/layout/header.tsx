import { BookOpen, Flame } from "lucide-react";

type HeaderProps = {
  rank: string;
  streakDays: number;
};

export function Header({ rank, streakDays }: HeaderProps) {
  return (
    <header className="site-header">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <div className="shell header-inner">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <BookOpen size={21} strokeWidth={2.6} />
          </span>
          <span>Scroll<span className="brand-accent">Sensei</span></span>
        </div>

        <ul className="header-stats" aria-label="Player status">
          <li className="status-chip">{rank}-Rank</li>
          <li className="status-chip">
            <Flame className="streak-icon" size={17} aria-hidden="true" />
            <span aria-label={`${streakDays} day streak`}>{streakDays}d streak</span>
          </li>
        </ul>
      </div>
    </header>
  );
}
