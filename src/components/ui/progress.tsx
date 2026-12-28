import type { CSSProperties } from "react";

export function Progress({ className, label, value, max }: { className?: string; label: string; value: number; max: number }) {
  const filled = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max}
    aria-valuenow={Math.min(max, Math.max(0, value))} className={`progress-meter ${className ?? ""}`}>
    <span style={{ "--filled": filled } as CSSProperties} />
  </div>;
}
