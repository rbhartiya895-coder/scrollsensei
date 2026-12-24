import type { ComponentProps } from "react";

type BadgeProps = ComponentProps<"span"> & { tone?: "neutral" | "accent" };

export function Badge({ className, tone = "neutral", ...props }: BadgeProps) {
  return <span {...props} data-tone={tone} className={`ui-badge ${className ?? ""}`} />;
}
