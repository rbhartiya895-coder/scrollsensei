"use client";

import { useEffect, useRef, useState } from "react";

/** Counts from the last shown number to `value`. Screen readers and reduced-motion users get the final number. */
export function CountUp({ value, from, play = true, delay = 0, duration = 700 }: {
  value: number; from?: number; play?: boolean; delay?: number; duration?: number;
}) {
  const [shown, setShown] = useState(from ?? value);
  const last = useRef(from ?? value);

  useEffect(() => {
    if (!play || last.current === value) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const begin = last.current;
    const start = performance.now() + (still ? 0 : delay);
    let frame = requestAnimationFrame(function step(now) {
      const progress = still ? 1 : Math.min(1, Math.max(0, (now - start) / duration));
      last.current = Math.round(begin + (value - begin) * (1 - (1 - progress) ** 3));
      setShown(last.current);
      if (progress < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, play, delay, duration]);

  return <><span aria-hidden="true">{play ? shown : value}</span><span className="sr-only">{value}</span></>;
}
