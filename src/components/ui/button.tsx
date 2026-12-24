import type { ComponentProps } from "react";

type Variant = "raised" | "quiet" | "option";

type ButtonStyle = {
  variant?: Variant;
};

export function Button({
  className,
  variant = "raised",
  type = "button",
  ...props
}: ButtonStyle & ComponentProps<"button">) {
  return <button {...props} type={type} data-variant={variant} className={`ui-button ${className ?? ""}`} />;
}

export function ButtonLink({
  className,
  variant = "raised",
  ...props
}: ButtonStyle & ComponentProps<"a"> & { href: string }) {
  return <a {...props} data-variant={variant} className={`ui-button ${className ?? ""}`} />;
}
