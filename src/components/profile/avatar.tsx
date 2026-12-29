import type { ReactNode } from "react";
import type { Profile } from "@/lib/schemas/profile";

type AvatarId = NonNullable<Profile["avatar"]>;
const ink = "#1b1230";

function Eyes({ y, gap, r = 3.6 }: { y: number; gap: number; r?: number }) {
  return <g className="avatar-eyes" stroke="none">{[32 - gap, 32 + gap].map((x) => <g key={x}>
    <circle cx={x} cy={y} r={r} fill={ink} /><circle cx={x + 1.3} cy={y - 1.4} r={r / 2.6} fill="#fff" />
  </g>)}</g>;
}

const art: Record<AvatarId, { sky: string; glow: string; face: ReactNode }> = {
  // An owl in reading glasses behind an open book.
  reader: { sky: "#6d4df2", glow: "#a58bff", face: <>
    <path d="M15 17l9 6h16l9-6v20c0 11-7 18-17 18S15 48 15 37z" fill="#ffb020" />
    <path d="M23 40c0-6 4-9 9-9s9 3 9 9v13H23z" fill="#ffe3a6" />
    <circle cx="24.5" cy="29" r="7.5" fill="#fff" /><circle cx="39.5" cy="29" r="7.5" fill="#fff" />
    <Eyes y={29} gap={7.5} r={4.4} />
    <path d="M29 35h6l-3 5z" fill="#ff6b1a" />
    <path d="M9 47q12-4 23 3 11-7 23-3v12q-12-4-23 3-11-7-23-3z" fill="#19c3a6" />
    <path d="M13 45q10-3 19 3 9-6 19-3v9q-10-3-19 3-9-6-19-3z" fill="#fff" /><path d="M32 48v9" fill="none" />
  </> },
  // A chick with a lightning crest.
  spark: { sky: "#ff3d71", glow: "#ff8a5c", face: <>
    <path d="M36 4L23 19h8l-4 11 15-16h-8z" fill="#fff04d" />
    <path d="M13 40c-6-1-8-6-7-10 5 0 9 3 10 7zM51 40c6-1 8-6 7-10-5 0-9 3-10 7z" fill="#ffb300" />
    <circle cx="32" cy="38" r="18" fill="#ffd21f" />
    <Eyes y={35} gap={7.5} r={4.2} />
    <circle cx="19.5" cy="42" r="3.2" fill="#ff8a5c" stroke="none" /><circle cx="44.5" cy="42" r="3.2" fill="#ff8a5c" stroke="none" />
    <path d="M27 41h10l-5 6z" fill="#ff6b1a" />
  </> },
  // A cat with a target on its headband.
  focus: { sky: "#00a9d6", glow: "#5fe3ff", face: <>
    <path d="M14 34V13l12 8h12l12-8v21c0 12-8 20-18 20s-18-8-18-20z" fill="#ff8a3d" />
    <path d="M23 43c0-4 4-6 9-6s9 2 9 6-4 8-9 8-9-4-9-8z" fill="#fff1dc" />
    <path d="M14 24h36v7H14z" fill="#e5174b" /><path d="M50 26l9-3-2 6 3 5-10-3z" fill="#e5174b" />
    <circle cx="32" cy="27.5" r="6" fill="#fff" /><circle cx="32" cy="27.5" r="2.4" fill="#e5174b" />
    <Eyes y={37.5} gap={9.5} r={3.6} />
    <path d="M30 41h4l-2 2.6z" fill={ink} /><path d="M27 46q2.5 2 5 0q2.5 2 5 0" fill="none" />
  </> },
  // A frog under a leaf.
  leaf: { sky: "#ffc21a", glow: "#fff08a", face: <>
    <circle cx="20" cy="27" r="9" fill="#3ddc6f" /><circle cx="44" cy="27" r="9" fill="#3ddc6f" />
    <path d="M9 41c0-10 10-15 23-15s23 5 23 15-10 15-23 15S9 51 9 41z" fill="#3ddc6f" />
    <path d="M17 47q15 9 30 0-2 8-15 8t-15-8z" fill="#c9f9b8" stroke="none" />
    <circle cx="20" cy="27" r="5.6" fill="#fff" /><circle cx="44" cy="27" r="5.6" fill="#fff" />
    <Eyes y={27} gap={12} r={3.6} />
    <circle cx="15.5" cy="41" r="3" fill="#ff7eb6" stroke="none" /><circle cx="48.5" cy="41" r="3" fill="#ff7eb6" stroke="none" />
    <path d="M21 43q11 8 22 0" fill="none" />
    <path d="M32 19C30 8 38 3 50 5c0 11-8 17-18 14zM32 19q6-6 12-9" fill="#12b886" />
  </> },
};

/** Decorative artwork. The nearby text or label carries the avatar's name. */
export function PlayerAvatar({ avatar, size = 40 }: { avatar: AvatarId; size?: number }) {
  const { sky, glow, face } = art[avatar];
  return <svg className="player-avatar" viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
    <circle cx="32" cy="32" r="31" fill={sky} /><circle cx="44" cy="18" r="17" fill={glow} opacity="0.7" />
    <g className="avatar-face" stroke={ink} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">{face}</g>
  </svg>;
}
