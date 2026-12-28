import type { CSSProperties } from "react";

const shapes = ["star", "scrap", "dot", "stroke"] as const;

/** Decorative ink-and-paper burst. Place inside a positioned element and change `key` to replay. */
export function Burst({ pieces = 18, spread = 9 }: { pieces?: number; spread?: number }) {
  return <span className="ink-burst" aria-hidden="true">
    {Array.from({ length: pieces }, (_, index) => {
      // Golden-angle spacing looks scattered and stays identical between server and client.
      const angle = index * 2.39996;
      const reach = spread * (0.55 + ((index * 7) % 10) / 20);
      return <i key={index} data-shape={shapes[index % shapes.length]} style={{
        "--x": `${(Math.cos(angle) * reach).toFixed(2)}rem`,
        "--y": `${(Math.sin(angle) * reach * 0.75 - 1.5).toFixed(2)}rem`,
        "--spin": `${((index * 97) % 540) - 270}deg`,
        "--wait": `${(index % 5) * 22}ms`,
      } as CSSProperties} />;
    })}
  </span>;
}
