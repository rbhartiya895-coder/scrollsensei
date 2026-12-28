"use client";

import Image from "next/image";
import { useState } from "react";
import orb from "@/assets/system/fox-orb.webp";
import { Burst } from "@/components/motion/burst";
import { useText } from "@/components/i18n/language-provider";

export function SenseiMascot() {
  const [taps, setTaps] = useState(0);
  const { tip, tips } = useText().home;

  return (
    <div className="mascot-stage">
      <button type="button" className="mascot-button" onClick={() => setTaps((count) => count + 1)} aria-label={tip}>
        <span key={taps} className="mascot-hop" data-hop={taps > 0}>
          <Image className="mascot" src={orb} alt="" sizes="(min-width: 860px) 300px, 132px" preload />
        </span>
        {taps > 0 && <Burst key={`burst-${taps}`} pieces={10} spread={7} />}
      </button>
      <p className="mascot-line" role="status">{taps > 0 && <span key={taps}>{tips[(taps - 1) % tips.length]}</span>}</p>
    </div>
  );
}
