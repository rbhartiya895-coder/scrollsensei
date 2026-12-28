import { BookCheck, Circle, Shield, Trophy } from "lucide-react";
import type { CSSProperties } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { dailyProgress } from "@/lib/progression/daily";

export function DailyProgress({ progress, shields }: { progress: ReturnType<typeof dailyProgress>; shields: number }) {
  return <Card as="section" className="profile-panel daily-progress" aria-labelledby="daily-progress-title">
    <h2 id="daily-progress-title">Daily goal</h2>
    <p className="daily-status"><BookCheck size={22} aria-hidden="true" />
      <strong>{progress.done ? "Goal complete · 1 of 1" : "0 of 1 activities complete"}</strong>
    </p>
    <p>Finish five practice questions or complete a Chapter Blitz in a saved lesson. The goal resets at midnight IST.</p>
    <p className="daily-status"><Shield size={21} aria-hidden="true" />
      <strong>{shields} {shields === 1 ? "shield" : "shields"} available</strong>
    </p>
    <p>Earn one every seven streak days. Shields cover missed days when you return.</p>
    <ButtonLink href="/library" variant="quiet">Open my library</ButtonLink>
    <h3>Achievements</h3>
    <ul className="achievement-list">
      {progress.achievements.map(({ name, description, earned }, index) => <li key={name} data-earned={earned} style={{ "--order": index } as CSSProperties}>
        <span className="achievement-seal">{earned ? <Trophy size={20} aria-hidden="true" /> : <Circle size={20} aria-hidden="true" />}</span>
        <div><strong>{name}</strong> · {earned ? "Earned" : "Locked"}<p>{description}</p></div>
      </li>)}
    </ul>
  </Card>;
}
