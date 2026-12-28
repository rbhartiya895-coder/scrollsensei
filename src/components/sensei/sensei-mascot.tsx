"use client";

import Image from "next/image";
import { useState, type PointerEvent } from "react";
import mascot from "@/assets/sensei-fox.webp";
import { Burst } from "@/components/motion/burst";
import quotes from "@/config/sensei-quotes.json";

export function SenseiMascot() {
  const [taps, setTaps] = useState(0);
  const lines = quotes.home.mascot;

  function lean(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse") return;
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--lean-x", ((event.clientX - box.left) / box.width - 0.5).toFixed(3));
    event.currentTarget.style.setProperty("--lean-y", ((event.clientY - box.top) / box.height - 0.5).toFixed(3));
  }

  function settle(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.style.removeProperty("--lean-x");
    event.currentTarget.style.removeProperty("--lean-y");
  }

  return (
    <div className="mascot-stage" onPointerMove={lean} onPointerLeave={settle}>
      <div className="mascot-halftone" aria-hidden="true" />
      <div className="mascot-burst" aria-hidden="true" />
      <button type="button" className="mascot-button" onClick={() => setTaps((count) => count + 1)}
        aria-label="Fox sensei peeking over an open book. Get a reading tip.">
        <span key={taps} className="mascot-hop" data-hop={taps > 0}>
          <Image
            className="mascot"
            src={mascot}
            alt=""
            sizes="(min-width: 860px) 360px, 240px"
            preload
          />
        </span>
        {taps > 0 && <Burst key={`burst-${taps}`} pieces={12} spread={8} />}
      </button>
      <p className="mascot-line" role="status">
        {taps > 0 && <span key={taps}>{lines[(taps - 1) % lines.length]}</span>}
      </p>
    </div>
  );
}
