"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLanguage, useText } from "@/components/i18n/language-provider";
import { SenseiCompanion } from "@/components/sensei/sensei-companion";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { blitzState, type BlitzAction, type BlitzState } from "@/lib/lessons/blitz";
import type { LessonQuestion } from "@/lib/lessons/contracts";

import { BlitzRewardDetails } from "./blitz-reward";
import { FlexButton } from "@/components/flex/flex-button";
import { AnswerButton, QuizClock, startClock, type RoundClock, type TileResult } from "./quiz-parts";

const flashMs = 260;

async function requestBlitz(endpoint: string, action: BlitzAction | undefined, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(endpoint, {
    cache: "no-store", signal,
    ...(action ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(action) } : {}),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.message);
  return body;
}

export function ChapterBlitz({ lessonId, questions, request = requestBlitz, demo = false, onReplay }: {
  lessonId: string; questions: LessonQuestion[]; request?: typeof requestBlitz; demo?: boolean; onReplay?: () => void;
}) {
  const router = useRouter();
  const { language } = useLanguage();
  const { blitz: text, quiz, sensei } = useText();
  const endpoint = `/api/lessons/${lessonId}/blitz`;
  const [state, setState] = useState<BlitzState | null>(null);
  const [clock, setClock] = useState<RoundClock>({ end: 0, left: 0 });
  const [urgent, setUrgent] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState<{ index: number; result: TileResult } | null>(null);
  const [played, setPlayed] = useState(false);
  const inFlight = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);

  const update = useCallback(async (action?: BlitzAction, signal?: AbortSignal) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError("");
    const send = async (next?: BlitzAction) => blitzState.parse(await request(endpoint, next,
      signal ? AbortSignal.any([signal, AbortSignal.timeout(12_000)]) : AbortSignal.timeout(12_000)));
    try {
      const current = await send(action);
      const verdict = action?.action === "save" && current.state === "active" ? current.verdicts?.[action.questionId] : undefined;
      if (action?.action === "save" && verdict !== undefined) {
        setPicked({ index: action.choiceIndex, result: verdict ? "correct" : "wrong" });
      }
      const flash = verdict === undefined ? null : new Promise((resolve) => setTimeout(resolve, flashMs));
      if (current.state === "active" && Object.keys(current.selections).length === 5) {
        // Finish straight away. Waiting for another tap would cost speed bonus.
        try {
          const [finished] = await Promise.all([send({ action: "finish" }), flash]);
          setPlayed(true);
          setState(finished);
        } catch (cause) {
          setState(current);
          throw cause;
        }
        return;
      }
      await flash;
      if (current.state === "active") {
        setClock(startClock(current.deadline, current.serverTime));
        setPlayed(true);
      }
      setState(current);
    } catch (cause) {
      if (!signal?.aborted) setError(cause instanceof Error && cause.name === "Error" ? cause.message : "Could not sync your Blitz. Try again.");
    } finally {
      inFlight.current = false;
      if (!signal?.aborted) {
        setPicked(null);
        setPending(false);
      }
    }
  }, [endpoint, request]);

  useEffect(() => {
    // Defer the initial read so Strict Mode cleanup can cancel its first setup.
    const abort = new AbortController();
    const initial = window.setTimeout(() => void update(undefined, abort.signal), 0);
    return () => { window.clearTimeout(initial); abort.abort(); };
  }, [update]);

  const phase = state?.state;
  const answered = state?.state === "active" ? Object.keys(state.selections).length : 0;
  useEffect(() => {
    if (phase !== "active") return;
    const refresh = () => { if (document.visibilityState === "visible") void update(); };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [phase, update]);

  useEffect(() => {
    if (phase === "finished" && !demo) router.refresh();
  }, [phase, router, demo]);

  useEffect(() => {
    if (phase !== "active" && phase !== "finished") return;
    // Keep the clock in view on small screens instead of scrolling only as far as the heading.
    heading.current?.focus({ preventScroll: true });
    if (phase === "finished" || answered === 0) heading.current?.closest(".quiz-card")?.scrollIntoView({ block: "start" });
  }, [phase, answered]);

  const question = state?.state === "active" ? questions.find(({ id }) => !(id in state.selections)) : undefined;

  function choose(questionId: string, choiceIndex: number) {
    if (inFlight.current) return;
    setPicked({ index: choiceIndex, result: "locked" });
    void update({ action: "save", questionId, choiceIndex });
  }

  return <section className="lesson-quiz chapter-blitz" aria-label="Chapter Blitz" lang={language}>
    {!state && !error && <p role="status">{text.checking}</p>}
    {error && <div role="alert" className="round-error"><p>{error}</p><Button disabled={pending} onClick={() => void update()}>{text.sync}</Button></div>}
    {state?.state === "ready" && <Card className="lesson-question">
      <SenseiCompanion mood="hype" line={sensei.ready} />
      <h2>{text.title}</h2>
      <p>{demo ? text.demoRules : text.rules}</p>
      <Button className="cta" disabled={pending} onClick={() => void update({ action: "start" })}>{text.start}</Button>
    </Card>}
    {state?.state === "ineligible" && <p role="status">{text.ineligible[state.reason]}</p>}
    {state?.state === "active" && <Card className="lesson-question quiz-card blitz-board" data-urgent={urgent} aria-busy={pending}>
      <QuizClock clock={clock} paused={pending} done={answered} onUrgent={() => setUrgent(true)}
        onExpire={() => { if (!error) void update(); }} />
      <p role="status" className="sr-only">{urgent ? text.hurry : ""}</p>
      {question ? <>
        <h2 ref={heading} tabIndex={-1} className="section-label">{quiz.question(answered + 1)}</h2>
        <div key={question.id} className="blitz-round">
          <p className="duel-prompt" id="blitz-prompt">{question.prompt}</p>
          {question.choices.map((choice, index) => <AnswerButton key={index} index={index} disabled={pending} aria-describedby="blitz-prompt"
            result={picked?.index === index ? picked.result : undefined} onClick={() => choose(question.id, index)}>{choice}</AnswerButton>)}
        </div>
        <SenseiCompanion mood={urgent ? "panic" : "think"} line={urgent ? sensei.urgent : sensei.play} />
      </> : <>
        <h2 ref={heading} tabIndex={-1}>{text.scoring}</h2>
        <SenseiCompanion mood="hype" line={sensei.saved} />
      </>}
    </Card>}
    {state?.state === "finished" && <>
      <Card className="lesson-question quiz-card">
        <h2 ref={heading} tabIndex={-1}>{state.timedOut ? text.timedOut : state.correct === 5 ? text.perfect : text.complete}</h2>
        <p className="quiz-score"><strong>{state.correct}</strong> {text.score}</p>
        {!state.timedOut && <p className="clear-time">{text.clear(60 - state.remainingSeconds)}</p>}
        {state.reward ? <BlitzRewardDetails reward={state.reward} celebrate={played}
          result={{ correct: state.correct, seconds: state.timedOut ? null : 60 - state.remainingSeconds }} /> : demo && <>
          <p>{text.demoNote}</p>
          <div className="action-row">
            {state.correct > 0 && <FlexButton card={{ kind: "blitz", correct: state.correct, seconds: state.timedOut ? null : 60 - state.remainingSeconds, elo: null }} />}
            {onReplay && <Button variant="quiet" onClick={onReplay}>{text.replay}</Button>}
          </div>
        </>}
      </Card>
      {questions.map((item, index) => {
        const feedback = state.review[item.id];
        if (!feedback) return null;
        const selected = state.selections[item.id];
        return <Card key={item.id} className="lesson-question blitz-review" data-correct={selected === feedback.correctIndex}>
          <h3>{index + 1}. {item.prompt}</h3>
          <p>{selected === undefined ? text.unanswered : `${text.yours} ${item.choices[selected]}`}</p>
          <p><strong>{text.answer} {item.choices[feedback.correctIndex]}</strong></p>
          <p>{feedback.explanation}</p>
        </Card>;
      })}
    </>}
  </section>;
}
