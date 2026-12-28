"use client";

import { Check } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { Burst } from "@/components/motion/burst";
import type { LessonLanguage } from "@/lib/lessons/languages";

/** Tap a takeaway once it makes sense. A reading aid only: nothing is saved or scored. */
export function TakeawayCards({ takeaways, language }: { takeaways: string[]; language?: LessonLanguage }) {
  const [clicked, setClicked] = useState<ReadonlySet<number>>(new Set());
  const all = clicked.size === takeaways.length;

  function toggle(index: number) {
    setClicked((current) => {
      const next = new Set(current);
      if (!next.delete(index)) next.add(index);
      return next;
    });
  }

  return <>
    <p className="takeaway-hint" role="status">
      {all ? "All clicked. Try the practice questions next." : "Tap each one when it clicks."}
    </p>
    <ul className="takeaway-cards">
      {takeaways.map((text, index) => <li key={text} style={{ "--order": index } as CSSProperties}>
        <button type="button" className="takeaway-card" aria-pressed={clicked.has(index)} onClick={() => toggle(index)}>
          <span lang={language}>{text}</span>
          <span className="takeaway-stamp" aria-hidden="true"><Check size={20} strokeWidth={3.5} /></span>
        </button>
      </li>)}
      {all && <Burst pieces={20} spread={11} />}
    </ul>
  </>;
}
