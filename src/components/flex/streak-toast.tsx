"use client";

import { X } from "lucide-react";
import { useState } from "react";
import { useLanguage, useText } from "@/components/i18n/language-provider";
import { useProfile } from "@/components/profile/profile-provider";
import { StreakFlame } from "@/components/gamification/streak-flame";
import { Button } from "@/components/ui/button";
import { FlexButton } from "./flex-button";

const isMilestone = (days: number) => days === 3 || (days > 0 && days % 7 === 0);

/** Offers a card when the saved streak reaches 3, 7, 14, 21… days while the app is open. */
export function StreakToast() {
  const { language } = useLanguage();
  const text = useText().flex;
  const { state } = useProfile();
  const profile = state.status === "ready" ? state.profile : null;
  const days = profile?.streak_days ?? null;
  const [seen, setSeen] = useState(days);
  const [milestone, setMilestone] = useState<number | null>(null);

  if (days !== seen) {
    setSeen(days);
    if (seen !== null && days !== null && days > seen && isMilestone(days)) setMilestone(days);
  }
  if (milestone === null || !profile) return null;

  return <aside className="streak-toast" role="status" lang={language}>
    <StreakFlame lit size={26} />
    <strong>{text.streakReached(milestone)}</strong>
    <FlexButton card={{ kind: "streak", days: milestone, shields: profile.streak_shields, longest: profile.longest_streak }} />
    <Button variant="quiet" className="dialog-close" aria-label={text.dismiss} onClick={() => setMilestone(null)}><X size={19} aria-hidden="true" /></Button>
  </aside>;
}
