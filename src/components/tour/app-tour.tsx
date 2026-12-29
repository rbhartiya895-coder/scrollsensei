"use client";

import { ArrowLeft, Compass, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { RankCrest } from "@/components/gamification/rank-crest";
import { useLanguage, useText } from "@/components/i18n/language-provider";
import { Burst } from "@/components/motion/burst";
import { useProfile } from "@/components/profile/profile-provider";
import { SenseiCompanion, type SenseiMood } from "@/components/sensei/sensei-companion";
import { Button } from "@/components/ui/button";
import type { InterfaceText } from "@/config/ui-text";

type StepKey = keyof InterfaceText["tour"]["steps"];
type Spot = { top: number; left: number; width: number; height: number };

/** Each step points at the element carrying the same `data-tour` value. Welcome has no target. */
const steps: { key: StepKey; mood: SenseiMood }[] = [
  { key: "welcome", mood: "hype" },
  { key: "upload", mood: "happy" },
  { key: "mission", mood: "happy" },
  { key: "learn", mood: "think" },
  { key: "blitz", mood: "panic" },
  { key: "duel", mood: "sensei" },
  { key: "rank", mood: "hype" },
  { key: "streak", mood: "happy" },
  { key: "menu", mood: "hype" },
];
const rankOrder = ["E", "D", "C", "B", "A", "S"];
const seenKey = "scrollsensei.tour";
const gap = 16;

const findTarget = (key: StepKey) => document.querySelector<HTMLElement>(`[data-tour="${key}"]`);
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function wasSeen() {
  try { return localStorage.getItem(seenKey) !== null; } catch { return true; }
}
function rememberSeen() {
  try { localStorage.setItem(seenKey, "1"); } catch { /* Storage can be blocked. The tour then never starts by itself. */ }
}

function spotAround({ top, left, width, height }: DOMRect, shift = 0): Spot {
  const pad = 6;
  return { top: top - shift - pad, left: left - pad, width: width + pad * 2, height: height + pad * 2 };
}

/** A walk through the real Home screen. It starts once for new players, and from the button or `/?tour=1` for anyone. */
export function AppTour({ missionHref }: { missionHref: string }) {
  const { language, setLanguage } = useLanguage();
  const text = useText().tour;
  const { state } = useProfile();
  const router = useRouter();
  const asked = useSearchParams().get("tour") === "1";
  const dialog = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const [route, setRoute] = useState<typeof steps>([]);
  const [index, setIndex] = useState(0);
  const [spot, setSpot] = useState<Spot | null>(null);
  const isNew = state.status === "ready" && state.profile.elo === 0 && state.profile.longest_streak === 0;
  const step = route[index];
  const last = index === route.length - 1;

  function start() {
    if (dialog.current?.open) return;
    // Uploads disappear while live AI is paused, so only keep steps that have something to point at.
    setRoute(steps.filter(({ key }) => key === "welcome" || findTarget(key)));
    setIndex(0);
    setSpot(null);
    dialog.current?.showModal();
    rememberSeen();
  }

  useEffect(() => {
    if (!asked && (!isNew || wasSeen())) return;
    const timer = setTimeout(() => {
      // A null state lets the router see the new address, so the menu can ask again.
      if (asked) window.history.replaceState(null, "", "/");
      // Another dialog may still be open, for example guest setup.
      if (!document.querySelector("dialog[open]")) start();
    }, 700);
    return () => clearTimeout(timer);
  }, [isNew, asked]);

  useEffect(() => {
    if (!step) return;
    const target = findTarget(step.key);
    let settle: ReturnType<typeof setTimeout>;
    const frame = requestAnimationFrame(() => {
      if (!target || !card.current) return setSpot(null);
      const box = target.getBoundingClientRect();
      // The header stays in place, so nothing needs to scroll.
      const header = document.querySelector(".site-header");
      if (header?.contains(target)) return setSpot(spotAround(box));
      // Centre the target in the space above the card. The page scrolls while the light moves straight to where it will end up.
      const room = card.current.getBoundingClientRect().top;
      const top = (header?.getBoundingClientRect().bottom ?? 0) + gap;
      const wanted = Math.max(top, (top + room - box.height) / 2);
      const limit = document.documentElement.scrollHeight - window.innerHeight;
      const scrollTo = Math.min(Math.max(0, window.scrollY + box.top - wanted), Math.max(0, limit));
      setSpot(spotAround(box, scrollTo - window.scrollY));
      window.scrollTo({ top: scrollTo, behavior: calm() ? "instant" : "smooth" });
    });
    const follow = () => {
      clearTimeout(settle);
      settle = setTimeout(() => { if (target) setSpot(spotAround(target.getBoundingClientRect())); }, 120);
    };
    window.addEventListener("scroll", follow, { passive: true });
    window.addEventListener("resize", follow);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(settle);
      window.removeEventListener("scroll", follow);
      window.removeEventListener("resize", follow);
    };
  }, [step, language]);

  function move(by: number) {
    // Back and the language button can leave with their step, so keep focus on the button that always stays.
    next.current?.focus();
    if (index + by >= route.length) {
      dialog.current?.close();
      router.push(missionHref);
    } else setIndex(Math.max(0, index + by));
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "ArrowRight" && !last) move(1);
    if (event.key === "ArrowLeft") move(-1);
  }

  return <>
    <Button variant="quiet" className="tour-start" aria-haspopup="dialog" onClick={start}>
      <Compass size={19} aria-hidden="true" /> {text.open}
    </Button>
    <dialog ref={dialog} className="tour" aria-label={text.label} lang={language} onKeyDown={onKeyDown}
      onClose={() => { setRoute([]); setSpot(null); }}>
      {step && <>
        <div className="tour-light" data-on={spot !== null} aria-hidden="true" style={spot ? {
          transform: `translate(${spot.left}px, ${spot.top}px)`, width: spot.width, height: spot.height,
        } : undefined} />
        <div className="tour-card" ref={card}>
          <Button variant="quiet" className="dialog-close" aria-label={text.skip} onClick={() => dialog.current?.close()}>
            <X size={21} aria-hidden="true" />
          </Button>
          <SenseiCompanion mood={step.mood} />
          <div className="tour-copy" aria-live="polite">
            <div key={step.key}>
              <h2>{text.steps[step.key][0]}</h2>
              <p>{text.steps[step.key][1]}</p>
            </div>
          </div>
          {step.key === "welcome" && <Button variant="quiet" className="tour-language" lang={language === "en" ? "hi" : "en"}
            onClick={() => setLanguage(language === "en" ? "hi" : "en")}>{text.switchLanguage}</Button>}
          {step.key === "rank" && <ul className="tour-ranks" aria-hidden="true">
            {rankOrder.map((rank, order) => <li key={rank} style={{ "--order": order } as CSSProperties}><RankCrest rank={rank} size={36} /></li>)}
          </ul>}
          <div className="tour-moves">
            {index > 0 && <Button variant="quiet" className="tour-back" aria-label={text.back} onClick={() => move(-1)}><ArrowLeft size={20} aria-hidden="true" /></Button>}
            <p className="tour-count"><span className="sr-only">{text.count(index + 1, route.length)}</span>
              <span aria-hidden="true">{route.map(({ key }, order) => <i key={key} data-on={order <= index} />)}</span></p>
            <Button ref={next} className="tour-next" autoFocus onClick={() => move(1)}>
              {last ? text.finish : index === 0 ? text.begin : text.next}
            </Button>
          </div>
          {last && <Burst />}
        </div>
      </>}
    </dialog>
  </>;
}
