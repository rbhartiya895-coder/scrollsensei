"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { SenseiCompanion } from "@/components/sensei/sensei-companion";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import quotes from "@/config/sensei-quotes.json";
import { blitzState, type BlitzAction, type BlitzState } from "@/lib/lessons/blitz";
import type { LessonQuestion } from "@/lib/lessons/contracts";

import { BlitzRewardDetails } from "./blitz-reward";
import { AnswerOption, QuizTimer } from "./quiz-parts";

const ineligible = {
  practice_revealed: "Practice has already revealed answers for this chapter. You can keep practicing.",
  missing_questions: "This chapter needs five saved questions to run a Blitz.",
  already_attempted: "You’ve already played a Blitz for another version of this chapter.",
};

async function requestBlitz(endpoint: string, action: BlitzAction | undefined, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(endpoint, {
    cache: "no-store", signal,
    ...(action ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(action) } : {}),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.message);
  return body;
}

export function ChapterBlitz({ lessonId, questions, request = requestBlitz }: {
  lessonId: string; questions: LessonQuestion[]; request?: typeof requestBlitz;
}) {
  const router = useRouter();
  const endpoint = `/api/lessons/${lessonId}/blitz`;
  const [state, setState] = useState<BlitzState | null>(null);
  const [end, setEnd] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [choice, setChoice] = useState<number | null>(null);
  const [played, setPlayed] = useState(false);
  const inFlight = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);

  const update = useCallback(async (action?: BlitzAction, signal?: AbortSignal) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError("");
    try {
      const current = blitzState.parse(await request(endpoint, action,
        signal ? AbortSignal.any([signal, AbortSignal.timeout(12_000)]) : AbortSignal.timeout(12_000)));
      if (current.state === "active") {
        const remaining = Math.max(0, Date.parse(current.deadline) - Date.parse(current.serverTime));
        setSeconds(Math.ceil(remaining / 1000));
        setEnd(performance.now() + remaining);
        setPlayed(true);
      }
      setState(current);
      if (action?.action === "save") setChoice(null);
    } catch (cause) {
      if (!signal?.aborted) setError(cause instanceof Error && cause.name === "Error" ? cause.message : "Could not sync your Blitz. Try again.");
    } finally {
      inFlight.current = false;
      if (!signal?.aborted) setPending(false);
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
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((end - performance.now()) / 1000));
      setSeconds(remaining);
      if (!remaining && !error) void update();
    };
    const interval = window.setInterval(tick, 250);
    const refresh = () => { if (document.visibilityState === "visible") void update(); };
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [phase, end, error, update]);

  useEffect(() => {
    if (phase === "finished") router.refresh();
  }, [phase, router]);

  useEffect(() => {
    if (phase !== "active" && phase !== "finished") return;
    // Keep the clock in view on small screens instead of scrolling only as far as the heading.
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest(".quiz-card")?.scrollIntoView({ block: "start" });
  }, [phase, answered]);

  function save(event: FormEvent<HTMLFormElement>, questionId: string) {
    event.preventDefault();
    if (choice !== null) void update({ action: "save", questionId, choiceIndex: choice });
  }

  const question = state?.state === "active" ? questions.find(({ id }) => !(id in state.selections)) : undefined;

  return <section className="lesson-quiz chapter-blitz" aria-label="Timed quiz">
    {!state && !error && <p role="status">Checking your Chapter Blitz…</p>}
    {error && <div role="alert"><p>{error}</p><Button type="button" variant="quiet" disabled={pending} onClick={() => void update()}>Sync attempt</Button></div>}
    {state?.state === "ready" && <Card className="lesson-question">
      <SenseiCompanion mood="hype" line={quotes.reactions.blitzReady} />
      <h2>Five questions in 60 seconds</h2>
      <p>Each answer locks when you save it. You have one attempt per chapter, and the timer keeps running if you leave or refresh.</p>
      <Button type="button" disabled={pending} onClick={() => void update({ action: "start" })}>Start Chapter Blitz</Button>
    </Card>}
    {state?.state === "ineligible" && <p role="status">{ineligible[state.reason]}</p>}
    {state?.state === "active" && <Card className="lesson-question quiz-card blitz-board" data-urgent={seconds <= 10} aria-busy={pending}>
      <span className="impact-word" aria-hidden="true">Blitz!</span>
      <QuizTimer seconds={seconds} done={answered} />
      <p role="status">{seconds === 0 ? "Time’s up. Checking saved answers." : seconds <= 10 ? "Ten seconds or less remaining." : ""}</p>
      {question ? <>
        <h2 ref={heading} tabIndex={-1}>Question {answered + 1} of 5</h2>
        <form key={question.id} className="blitz-round" onSubmit={(event) => save(event, question.id)}>
          <fieldset disabled={pending || seconds === 0}>
            <legend>{question.prompt}</legend>
            {question.choices.map((text, index) => <AnswerOption key={index} index={index} checked={choice === index}
              result={pending && choice === index ? "locked" : undefined} onChange={() => setChoice(index)} required>{text}</AnswerOption>)}
          </fieldset>
          <Button type="submit" className="quiz-check" variant={choice === null ? "quiet" : "raised"}
            disabled={pending || seconds === 0 || choice === null}>Save answer</Button>
        </form>
        <SenseiCompanion mood={seconds <= 10 ? "panic" : choice === null ? "idle" : "think"}
          line={seconds <= 10 ? quotes.reactions.blitzUrgent : quotes.reactions.blitzPlay} />
      </> : <>
        <h2 ref={heading} tabIndex={-1}>All five answers saved</h2>
        <Button type="button" disabled={pending || seconds === 0} onClick={() => void update({ action: "finish" })}>Finish Chapter Blitz</Button>
        <SenseiCompanion mood="hype" line={quotes.reactions.blitzSaved} />
      </>}
    </Card>}
    {state?.state === "finished" && <>
      <Card className="lesson-question quiz-card">
        <h2 ref={heading} tabIndex={-1}>{state.timedOut ? "Time’s up" : "Blitz complete"}</h2>
        <p className="quiz-score"><strong>{state.correct}</strong> of 5 correct</p>
        {state.reward && <BlitzRewardDetails reward={state.reward} celebrate={played} />}
      </Card>
      {questions.map((item, index) => {
        const feedback = state.review[item.id];
        if (!feedback) return null;
        const selected = state.selections[item.id];
        return <Card key={item.id} className="lesson-question blitz-review" data-correct={selected === feedback.correctIndex}>
          <h3>{index + 1}. {item.prompt}</h3>
          <p>{selected === undefined ? "Unanswered" : `Your answer: ${item.choices[selected]}`}</p>
          <p><strong>Correct answer: {item.choices[feedback.correctIndex]}</strong></p>
          <p>{feedback.explanation}</p>
        </Card>;
      })}
    </>}
  </section>;
}
