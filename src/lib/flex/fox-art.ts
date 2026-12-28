import type { StaticImageData } from "next/image";
import a from "@/assets/mascot/fox-a.webp";
import b from "@/assets/mascot/fox-b.webp";
import c from "@/assets/mascot/fox-c.webp";
import d from "@/assets/mascot/fox-d.webp";
import e from "@/assets/mascot/fox-e.webp";
import s from "@/assets/mascot/fox-s.webp";

const art: Record<string, StaticImageData> = { E: e, D: d, C: c, B: b, A: a, S: s };

export function foxArt(rank: string) {
  return art[rank] ?? e;
}
