import Image from "next/image";
import a from "@/assets/system/crest-a.webp";
import b from "@/assets/system/crest-b.webp";
import c from "@/assets/system/crest-c.webp";
import d from "@/assets/system/crest-d.webp";
import e from "@/assets/system/crest-e.webp";
import s from "@/assets/system/crest-s.webp";

const crests: Record<string, typeof a> = { E: e, D: d, C: c, B: b, A: a, S: s };

/** Decorative. Nearby text names the rank. */
export function RankCrest({ rank, size }: { rank: string; size: number }) {
  return <Image className="rank-crest" src={crests[rank] ?? e} alt="" width={size} height={size} sizes={`${size}px`} loading="eager" />;
}
