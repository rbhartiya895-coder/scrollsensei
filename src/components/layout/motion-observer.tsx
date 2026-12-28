"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export function MotionObserver() {
  const pathname=usePathname();
  useEffect(()=>{
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries) {
        entry.target.classList.toggle("motion-visible",entry.isIntersecting && !document.hidden);
      }
    },{threshold:0.05});
    const selector=".mascot-stage, .lesson-question, .lesson-card, .profile-panel, .lesson-reading";
    const observe=()=>document.querySelectorAll(selector).forEach(element=>observer.observe(element));
    observe();
    const mutations=new MutationObserver(observe);
    mutations.observe(document.body,{childList:true,subtree:true});
    const visibility=()=>{ if(document.hidden) document.querySelectorAll(".motion-visible").forEach(e=>e.classList.remove("motion-visible")); else observe(); };
    document.addEventListener("visibilitychange",visibility);
    return ()=>{observer.disconnect();mutations.disconnect();document.removeEventListener("visibilitychange",visibility);};
  },[pathname]);
  return null;
}
