import type { ComponentProps } from "react";

type CardProps = ComponentProps<"div"> & { as?: "div" | "section" | "article" };

export function Card({ as: Element = "div", className, ...props }: CardProps) {
  return <Element {...props} className={`panel ${className ?? ""}`} />;
}
