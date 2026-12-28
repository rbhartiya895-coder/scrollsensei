import Image from "next/image";
import { foxArt } from "@/lib/flex/fox-art";

/** The full fox artwork for a rank. Decorative: nearby text names the rank. */
export function FoxForm({ rank, layer, className = "", sizes = "(min-width: 860px) 400px, 92vw" }: { rank: string; layer?: string; className?: string; sizes?: string }) {
  return <Image className={`fox-form ${className}`} data-layer={layer} src={foxArt(rank)} alt="" sizes={sizes} loading="eager" />;
}
