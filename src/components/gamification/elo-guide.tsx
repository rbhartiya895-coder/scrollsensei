import { BookCheck, Swords, Zap } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

/** The scoring itself runs on the server. This only says what it does. */
export function EloGuide() {
  return <Card as="section" className="profile-panel elo-guide" aria-labelledby="elo-guide-title">
    <h2 id="elo-guide-title">How to earn Elo</h2>
    <ul>
      <li data-earns="true"><Zap size={24} aria-hidden="true" /><div><strong>Chapter Blitz</strong>
        <p>20 Elo for each right answer. Get three or more right and every second left adds 1. All five right adds 25. Your streak adds up to 50% on top.</p></div></li>
      <li data-earns="true"><Swords size={24} aria-hidden="true" /><div><strong>Friend duel</strong>
        <p>60 Elo for a win, or 85 against someone at least 300 Elo above you. 15 if you lose, nothing for a tie.</p></div></li>
      <li><BookCheck size={24} aria-hidden="true" /><div><strong>Practice questions</strong>
        <p>No Elo. Finishing all five completes your daily goal and keeps your streak going.</p></div></li>
    </ul>
    <p className="elo-tip"><strong>Play before you practise.</strong> Practice shows the right answers, so that chapter can no longer be used for a Blitz or a duel.</p>
    <ButtonLink href="/library">Choose a chapter</ButtonLink>
  </Card>;
}
