"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, ViewTransition, type ReactNode } from "react";

// These pages show saved answers, notes and statuses. The router restores an old copy on
// Back/Forward, so load them again as full page visits always have.
const freshOnReturn = /^\/(lessons|library|challenges)(\/|$)/;

export function PageStage({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const current = useRef(pathname);

  useEffect(() => { current.current = pathname; }, [pathname]);
  useEffect(() => {
    const onReturn = () => {
      if (window.location.pathname !== current.current && freshOnReturn.test(window.location.pathname)) {
        window.location.reload();
      }
    };
    // Capture runs before the router's own listener, while `current` still holds the page being left.
    window.addEventListener("popstate", onReturn, true);
    return () => window.removeEventListener("popstate", onReturn, true);
  }, []);

  return <ViewTransition key={pathname} default="none"
    enter={{ default: "page-in", "nav-back": "page-in-back" }}
    exit={{ default: "page-out", "nav-back": "page-out-back" }}>
    {children}
  </ViewTransition>;
}
