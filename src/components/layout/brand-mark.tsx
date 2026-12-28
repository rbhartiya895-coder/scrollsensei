/** Fox-and-scroll mark. The Flex Card draws the same shapes on canvas. */
export const markShapes = [
  { d: "M6 40h52v11H6z", fill: "#f6e7c1" },
  { d: "M4 37.500a4 4 0 0 1 8 0v16a4 4 0 0 1-8 0zM52 37.500a4 4 0 0 1 8 0v16a4 4 0 0 1-8 0z", fill: "#facc15" },
  { d: "M11 4l12 9h18l12-9 2 21-9 13-14 10-14-10-9-13z", fill: "#ff7a1a" },
  { d: "M14 9.500l6 5-5 7zM50 9.500l-6 5 5 7z", fill: "#2a1206" },
  { d: "M10 26l12 1 10 12 10-12 12-1-8 12-14 10-14-10z", fill: "#fff4df" },
  { d: "M17 24l9 3-2 4-6-2zM47 24l-9 3 2 4 6-2z", fill: "#00e5ff" },
  { d: "M28.500 40.500h7L32 45z", fill: "#17100b" },
] as const;

export function BrandMark({ size = 34 }: { size?: number }) {
  return <svg className="brand-mark" width={size} height={size} viewBox="0 0 64 60" aria-hidden="true">
    {markShapes.map(({ d, fill }) => <path key={d} d={d} fill={fill} />)}
  </svg>;
}
