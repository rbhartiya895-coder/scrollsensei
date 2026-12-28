import Link from "next/link";
import type { ComponentProps } from "react";
import { LinkPending } from "@/components/motion/link-pending";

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
  children,
  transitionTypes,
  ...props
}: ButtonStyle & ComponentProps<"a"> & { href: string; transitionTypes?: string[] }) {
  const shared = { ...props, "data-variant": variant, className: `ui-button ${className ?? ""}` };
  // In-page anchors keep native focus handling. Auth pages load fully so sessions and CAPTCHA start clean.
  if (props.href.startsWith("#") || props.href.startsWith("/auth")) return <a {...shared}>{children}</a>;
  // Every route is dynamic, so prefetching would add server and auth work for links nobody opens.
  return <Link {...shared} prefetch={false} transitionTypes={transitionTypes}>{children}<LinkPending /></Link>;
}
