"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

// Loops pause offscreen. Everything else arrives once and then stays put.
const loops = ".mascot-stage, .streak-flame, .rank-up";
const arrivals = ".lesson-card, .profile-panel, .lesson-reading, .chapter-card, .mission, .rank-card, .concept-map";

export function MotionObserver() {
  const pathname = usePathname();
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (target.matches(loops)) target.classList.toggle("motion-visible", isIntersecting && !document.hidden);
        else if (isIntersecting) {
          target.classList.add("motion-visible");
          observer.unobserve(target);
        }
      }
    }, { threshold: 0.05 });
    const observe = () => document.querySelectorAll(`${loops}, ${arrivals}`).forEach((element) => {
      if (element.matches(loops) || !element.classList.contains("motion-visible")) observer.observe(element);
    });
    observe();
    const mutations = new MutationObserver(observe);
    mutations.observe(document.body, { childList: true, subtree: true });
    const visibility = () => {
      document.querySelectorAll(loops).forEach((element) => {
        observer.unobserve(element);
        if (document.hidden) element.classList.remove("motion-visible");
      });
      if (!document.hidden) observe();
    };
    document.addEventListener("visibilitychange", visibility);
    return () => {
      observer.disconnect();
      mutations.disconnect();
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [pathname]);
  return null;
}
