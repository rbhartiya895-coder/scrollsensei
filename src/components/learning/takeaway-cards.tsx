"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { useLanguage, useText } from "@/components/i18n/language-provider";
import { Burst } from "@/components/motion/burst";
import type { LessonLanguage } from "@/lib/lessons/languages";

const cardXp = 5;

/** Tap a takeaway once it makes sense. XP is for this visit only: the app does not store XP. */
export function TakeawayCards({ takeaways, language }: { takeaways: string[]; language?: LessonLanguage }) {
  const { language: interfaceLanguage } = useLanguage();
  const { takeaways: text, practice } = useText();
  const [clicked, setClicked] = useState<ReadonlySet<number>>(new Set());
  const [rewarded, setRewarded] = useState<ReadonlySet<number>>(new Set());
  const all = clicked.size === takeaways.length;

  function toggle(index: number) {
    const next = new Set(clicked);
    if (!next.delete(index)) next.add(index);
    setClicked(next);
    // Each card gives XP once, however often it is tapped.
    if (next.has(index)) setRewarded(new Set(rewarded).add(index));
  }

  return <>
    <p className="takeaway-hint" lang={interfaceLanguage}><span role="status">{all ? text.done : text.hint}</span> {rewarded.size > 0 && practice.xpNote}</p>
    <ul className="takeaway-cards">
      {takeaways.map((takeaway, index) => <li key={takeaway}>
        <button type="button" className="takeaway-card" aria-pressed={clicked.has(index)} onClick={() => toggle(index)}>
          <span lang={language}>{takeaway}</span>
          <span className="takeaway-stamp" aria-hidden="true"><Check size={20} strokeWidth={3.5} /></span>
        </button>
        {rewarded.has(index) && <span className="xp-toast" role="status">+{cardXp} XP</span>}
      </li>)}
      {all && <Burst pieces={14} spread={10} />}
    </ul>
  </>;
}
