import { Check, Lock, Timer, X } from "lucide-react";
import type { ComponentProps, CSSProperties, ReactNode } from "react";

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
  return <label className="answer-tile" data-result={result} style={{ "--order": index } as CSSProperties}>
    <input {...input} type="radio" name="choice" value={index} />
    <TileBody {...{ index, result, language }}>{children}</TileBody>
  </label>;
}

export function AnswerButton({ index, result, children, ...button }: {
  index: number; result?: TileResult;
} & ComponentProps<"button">) {
  return <button {...button} type="button" className="answer-tile" data-result={result}
    style={{ "--order": index } as CSSProperties}><TileBody {...{ index, result }}>{children}</TileBody></button>;
}

/** `done` counts saved answers. The dots never show whether an answer was right. */
export function QuizTimer({ seconds, done, total = 60, rounds = 5 }: { seconds: number; done: number; total?: number; rounds?: number }) {
  return <div className="quiz-timer" data-urgent={seconds <= 10}>
    <p className="blitz-clock" role="timer" aria-label="Time remaining">
      <Timer size={20} aria-hidden="true" /><span key={seconds <= 10 ? seconds : "calm"}>{seconds}s</span> left
    </p>
    <div className="round-dots" aria-hidden="true">
      {Array.from({ length: rounds }, (_, index) => <i key={index} data-state={index < done ? "done" : index === done ? "now" : "next"} />)}
    </div>
    <div className="fuse" aria-hidden="true">
      <span style={{ "--left": Math.min(1, seconds / total) } as CSSProperties}><i /></span>
    </div>
  </div>;
}
