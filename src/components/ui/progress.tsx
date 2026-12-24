import type { ComponentProps } from "react";

type ProgressProps = Omit<ComponentProps<"progress">, "aria-label"> & { label: string };

export function Progress({ className, label, ...props }: ProgressProps) {
  return <progress {...props} aria-label={label} className={`progress-meter ${className ?? ""}`} />;
}
