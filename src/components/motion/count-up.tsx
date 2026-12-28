"use client";

import { useEffect, useState } from "react";

/** Counts to `value` once. Screen readers and reduced-motion users get the final number. */
export function CountUp({ value, from = 0, play = true, delay = 0, duration = 800 }: {
  value: number; from?: number; play?: boolean; delay?: number; duration?: number;
}) {
  const [shown, setShown] = useState(from);

  useEffect(() => {
    if (!play) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now() + (still ? 0 : delay);
    let frame = requestAnimationFrame(function step(now) {
      const progress = still ? 1 : Math.min(1, Math.max(0, (now - start) / duration));
      setShown(Math.round(from + (value - from) * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, from, play, delay, duration]);

  return <><span aria-hidden="true">{play ? shown : value}</span><span className="sr-only">{value}</span></>;
}
