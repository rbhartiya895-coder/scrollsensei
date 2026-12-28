"use client";

import { useTheme } from "@/components/theme/theme-provider";
import { foxForm } from "@/config/mascot";

export type SenseiMood = "idle" | "think" | "happy" | "oops" | "panic" | "hype" | "sensei";

const ink = "#111111";

function Eyes({ mood, dark }: { mood: SenseiMood; dark: boolean }) {
  const line = dark ? "#fff3df" : ink;
  if (mood === "happy") return <g fill="none" stroke={line} strokeWidth="4.5" strokeLinecap="round">
    <path d="M37 66q7-10 14 0" /><path d="M69 66q7-10 14 0" />
  </g>;
  if (mood === "oops") return <g fill="none" stroke={line} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M38 57l11 6-11 6" /><path d="M82 57l-11 6 11 6" />
  </g>;
  if (mood === "hype") return <g fill="#facc15" stroke={ink} strokeWidth="2.5" strokeLinejoin="round">
    <path d="M44 51l3.4 7.4 8.1.9-6 5.5 1.6 8-7.1-4-7.1 4 1.6-8-6-5.5 8.1-.9z" />
    <path d="M76 51l3.4 7.4 8.1.9-6 5.5 1.6 8-7.1-4-7.1 4 1.6-8-6-5.5 8.1-.9z" />
  </g>;
  if (mood === "sensei") return <g fill="#00e5ff" stroke={ink} strokeWidth="2.5" strokeLinejoin="round">
    <path d="M32 58l21 5-4 8q-10 3-17-13z" /><path d="M88 58l-21 5 4 8q10 3 17-13z" />
  </g>;
  const wide = mood === "panic";
  const look = mood === "think" ? { x: 2.5, y: -3.5 } : { x: 0, y: 0 };
  return <g>
    {[44, 76].map((x) => <g key={x}>
      {(wide || dark) && <circle cx={x} cy="63" r="10" fill="#fff" stroke={ink} strokeWidth="3" />}
      <ellipse cx={x + look.x} cy={63 + look.y} rx={wide ? 4 : 6.5} ry={wide ? 4.5 : 9} fill={ink} />
      <circle cx={x + look.x + 2} cy={59.5 + look.y} r={wide ? 1.3 : 2.6} fill="#fff" />
    </g>)}
    {!wide && <g stroke={ink} strokeWidth="3.5" strokeLinecap="round">
      <path d="M33 50l14 4" /><path d={mood === "think" ? "M73 48l14-3" : "M87 50l-14 4"} />
    </g>}
  </g>;
}

const mouths: Record<SenseiMood, { d: string; open?: boolean }> = {
  idle: { d: "M52 79q4 5 8 0q4 5 8 0" },
  think: { d: "M55 81h9" },
  happy: { d: "M50 77q10 4 20 0q-1 14-10 14t-10-14z", open: true },
  oops: { d: "M50 83q3.5-5 7 0t7 0t6 0" },
  panic: { d: "M55 82a5 5.5 0 1 0 10 0a5 5.5 0 1 0-10 0z", open: true },
  sensei: { d: "M51 80q9 5 18-2" },
  hype: { d: "M47 76q13 5 26 0q-1 17-13 17t-13-17z", open: true },
};

/** A small drawn version of the fox sensei. Decorative: nearby text must carry the meaning. */
export function SenseiCompanion({ mood, line, rank }: { mood: SenseiMood; line?: string; rank?: string }) {
  const { playerRank } = useTheme();
  const form = foxForm(rank ?? playerRank);
  const mouth = mouths[mood];
  return <div className="companion" data-mood={mood} aria-hidden="true">
    <svg key={mood} className="companion-fox" viewBox="0 0 120 116" strokeLinejoin="round">
      <g stroke={ink} strokeWidth="4">
        <g className="companion-ear" data-side="left">
          <path d="M22 52C12 32 12 16 19 5c14 6 27 18 32 32z" fill={form.mark} />
          <path d="M27 45c-5-12-6-20-4-27 8 5 15 13 18 22z" fill={form.fur} stroke="none" />
        </g>
        <g className="companion-ear" data-side="right">
          <path d="M98 52c10-20 10-36 3-47-14 6-27 18-32 32z" fill={form.mark} />
          <path d="M93 45c5-12 6-20 4-27-8 5-15 13-18 22z" fill={form.fur} stroke="none" />
        </g>
        <path d="M44 100l16 13 16-13 9-8H35z" fill={form.cloth} />
        <path d="M60 32c-8-3-10-10-5-18 1 6 5 6 8 5 6 1 8 7 4 13 16 1 28 9 32 20l9 5-7 5 5 8-9 2c-6 16-21 25-37 25S29 88 23 72l-9-2 5-8-7-5 9-5c4-11 20-20 39-20z" fill={form.fur} />
      </g>
      <g stroke={form.mark} strokeWidth="4" strokeLinecap="round">
        <path d="M27 74l9 1M30 81l8-2M93 74l-9 1M90 81l-8-2" />
      </g>
      {form.band && <g stroke={ink} strokeWidth="3">
        <path d="M24 47q36-13 72 0l-1-9q-35-13-70 0z" fill={form.band} /><path d="M46 31h28v10H46z" fill="#dbe7ef" /><path d="M60 32l4 4-4 4-4-4z" fill={form.gem} strokeWidth="1.5" />
        <path d="M96 40l16-6-5 8 9 5-19 0z" fill={form.band} />
      </g>}
      {form.crown && <g stroke={ink} strokeWidth="3">
        <path d="M38 40l-5-22 14 9 13-19 13 19 14-9-5 22q-22-8-44 0z" fill={form.crown} /><path d="M60 21l5 7-5 7-5-7z" fill={form.gem} strokeWidth="2" />
      </g>}
      <Eyes mood={mood} dark={form.dark} />
      <path d="M57 72h6l-3 3.500z" fill={ink} stroke={ink} strokeWidth="2" />
      <path d={mouth.d} fill={mouth.open ? "#f87171" : "none"} stroke={form.dark && !mouth.open ? "#fff3df" : ink} strokeWidth="3" strokeLinecap="round" />
      {(mood === "panic" || mood === "oops") && <path className="companion-sweat" d="M100 44c5 7 6 12 1 13s-7-5-1-13z" fill="#7dd3fc" stroke={ink} strokeWidth="2.5" />}
    </svg>
    {line && <p key={line} className="companion-line">{line}</p>}
  </div>;
}
