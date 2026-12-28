"use client";

import { Check, Lock, Timer, X } from "lucide-react";
import { useEffect, useEffectEvent, useState, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import { useText } from "@/components/i18n/language-provider";

export type TileResult = "correct" | "wrong" | "missed" | "locked";

const icons = { correct: Check, wrong: X, missed: Check, locked: Lock };

function TileBody({ index, result, language, children }: {
  index: number; result?: TileResult; language?: string; children: ReactNode;
}) {
  const Icon = result && icons[result];
  return <>
    <span className="answer-key" aria-hidden="true">{Icon ? <Icon size={17} strokeWidth={3.2} /> : "ABCD"[index]}</span>
    <span lang={language}>{children}</span>
  </>;
}

/** A radio button drawn as a tile, so arrow keys, form data and screen readers work as usual. */
export function AnswerOption({ index, result, language, children, ...input }: {
  index: number; result?: TileResult; language?: string;
} & Omit<ComponentProps<"input">, "type" | "value">) {
  return <label className="answer-tile" data-result={result}>
    <input {...input} type="radio" name="choice" value={index} />
    <TileBody {...{ index, result, language }}>{children}</TileBody>
  </label>;
}

export function AnswerButton({ index, result, children, ...button }: {
  index: number; result?: TileResult;
} & ComponentProps<"button">) {
  return <button {...button} type="button" className="answer-tile" data-result={result}>
    <TileBody {...{ index, result }}>{children}</TileBody>
  </button>;
}

/** The time left when the server last answered. `end` is that moment on this page's own clock. */
export type RoundClock = { end: number; left: number };

export function startClock(deadline: string, serverTime: string): RoundClock {
  const left = Math.max(0, Date.parse(deadline) - Date.parse(serverTime));
  return { end: performance.now() + left, left };
}

const roundMs = 60_000;

/**
 * Ticks on its own, so a new second never re-renders the question, the answers or the mascot.
 * The burning fuse is one compositor animation. `paused` holds the display while an answer is
 * being saved; the server still owns the deadline and the next `clock` corrects the display.
 */
export function QuizClock({ clock, paused = false, done, rounds = 5, onUrgent, onExpire }: {
  clock: RoundClock; paused?: boolean; done: number; rounds?: number; onUrgent?: () => void; onExpire: () => void;
}) {
  const text = useText().clock;
  const [seconds, setSeconds] = useState(Math.ceil(clock.left / 1000));
  const urgent = seconds <= 10;
  const expire = useEffectEvent(onExpire);
  const warn = useEffectEvent(() => onUrgent?.());

  useEffect(() => {
    if (paused) return;
    let timer: number;
    const tick = () => {
      const left = Math.max(0, clock.end - performance.now());
      const shown = Math.ceil(left / 1000);
      setSeconds(shown);
      if (shown <= 10) warn();
      if (left <= 0) {
        expire();
        timer = window.setTimeout(tick, 1000);
      } else timer = window.setTimeout(tick, left - (shown - 1) * 1000 + 5);
    };
    timer = window.setTimeout(tick, 0);
    return () => window.clearTimeout(timer);
  }, [clock, paused]);

  return <div className="quiz-timer" data-urgent={urgent} data-paused={paused}>
    <p className="blitz-clock" role="timer" aria-label={text.remaining}>
      <Timer size={20} aria-hidden="true" /><span key={urgent ? seconds : "calm"}>{seconds}s</span>
    </p>
    <RoundDots done={done} rounds={rounds} />
    <div className="fuse" aria-hidden="true">
      <span key={clock.end} style={{ animationDelay: `${Math.round(clock.left - roundMs)}ms` }} />
    </div>
  </div>;
}

/** Counts saved answers. The dots never show whether an answer was right. */
export function RoundDots({ done, rounds = 5 }: { done: number; rounds?: number }) {
  return <div className="round-dots" aria-hidden="true">
    {Array.from({ length: rounds }, (_, index) => <i key={index} data-state={index < done ? "done" : index === done ? "now" : "next"} />)}
  </div>;
}

export function ResultDots({ label, results }: { label: string; results: (boolean | null)[] }) {
  const right = results.filter(Boolean).length;
  return <div className="result-dots" role="img" aria-label={`${label}: ${right} / ${results.length}`}>
    {results.map((result, index) => <i key={index} data-state={result === null ? "none" : result ? "right" : "wrong"}
      style={{ "--order": index } as CSSProperties}>{result === null ? null : result ? <Check size={15} strokeWidth={4} /> : <X size={15} strokeWidth={4} />}</i>)}
  </div>;
}
