"use client";

import { useRouter } from "next/navigation";
import { Timer } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { blitzState, type BlitzAction, type BlitzState } from "@/lib/lessons/blitz";
import type { LessonQuestion } from "@/lib/lessons/contracts";

import { BlitzRewardDetails } from "./blitz-reward";

const ineligible = {
  practice_revealed: "Practice has already revealed answers for this chapter. You can keep practicing.",
  missing_questions: "This chapter needs five saved questions to run a Blitz.",
  already_attempted: "You’ve already played a Blitz for another version of this chapter.",
};

export function ChapterBlitz({ lessonId, questions }: { lessonId: string; questions: LessonQuestion[] }) {
  const router = useRouter();
  const endpoint = `/api/lessons/${lessonId}/blitz`;
  const [state, setState] = useState<BlitzState | null>(null);
  const [end, setEnd] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);

  const update = useCallback(async (action?: BlitzAction, signal?: AbortSignal) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError("");
    try {
      const response = await fetch(endpoint, {
        cache: "no-store",
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12_000)]) : AbortSignal.timeout(12_000),
        ...(action ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(action) } : {}),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message);
      const current = blitzState.parse(body);
      if (current.state === "active") {
        const remaining = Math.max(0, Date.parse(current.deadline) - Date.parse(current.serverTime));
        setSeconds(Math.ceil(remaining / 1000));
        setEnd(performance.now() + remaining);
      }
      setState(current);
    } catch (cause) {
      if (!signal?.aborted) setError(cause instanceof Error && cause.name === "Error" ? cause.message : "Could not sync your Blitz. Try again.");
    } finally {
      inFlight.current = false;
      if (!signal?.aborted) setPending(false);
    }
  }, [endpoint]);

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
    if (phase === "active" || phase === "finished") heading.current?.focus();
  }, [phase, answered]);

  function save(event: FormEvent<HTMLFormElement>, questionId: string) {
    event.preventDefault();
    const selected = new FormData(event.currentTarget).get("choice");
    if (typeof selected === "string") void update({ action: "save", questionId, choiceIndex: Number(selected) });
  }

  const question = state?.state === "active" ? questions.find(({ id }) => !(id in state.selections)) : undefined;

  return <section className="lesson-quiz chapter-blitz" aria-label="Timed quiz">
    {!state && !error && <p role="status">Checking your Chapter Blitz…</p>}
    {error && <div role="alert"><p>{error}</p><Button type="button" variant="quiet" disabled={pending} onClick={() => void update()}>Sync attempt</Button></div>}
    {state?.state === "ready" && <Card className="lesson-question">
      <h2>Five questions in 60 seconds</h2>
      <p>Each answer locks when you save it. You have one attempt per chapter, and the timer keeps running if you leave or refresh.</p>
      <Button type="button" disabled={pending} onClick={() => void update({ action: "start" })}>Start Chapter Blitz</Button>
    </Card>}
    {state?.state === "ineligible" && <p role="status">{ineligible[state.reason]}</p>}
    {state?.state === "active" && <Card className="lesson-question" aria-busy={pending}>
      <div className="blitz-clock" role="timer" aria-label="Time remaining"><Timer size={20} aria-hidden="true" />{seconds}s left</div>
      <p role="status">{seconds === 0 ? "Time’s up. Checking saved answers." : seconds <= 10 ? "Ten seconds or less remaining." : ""}</p>
      {question ? <>
        <h2 ref={heading} tabIndex={-1}>Question {answered + 1} of 5</h2>
        <form key={question.id} onSubmit={(event) => save(event, question.id)}>
          <fieldset disabled={pending || seconds === 0}>
            <legend>{question.prompt}</legend>
            {question.choices.map((choice, index) => <label key={index}>
              <input name="choice" type="radio" value={index} required /> {choice}
            </label>)}
          </fieldset>
          <Button type="submit" disabled={pending || seconds === 0}>Save answer</Button>
        </form>
      </> : <>
        <h2 ref={heading} tabIndex={-1}>All five answers saved</h2>
        <Button type="button" disabled={pending || seconds === 0} onClick={() => void update({ action: "finish" })}>Finish Chapter Blitz</Button>
      </>}
    </Card>}
    {state?.state === "finished" && <>
      <Card className="lesson-question">
        <h2 ref={heading} tabIndex={-1}>{state.timedOut ? "Time’s up" : "Blitz complete"}</h2>
        <p>{state.correct} of 5 correct</p>
        {state.reward && <BlitzRewardDetails reward={state.reward} />}
      </Card>
      {questions.map((item, index) => {
        const feedback = state.review[item.id];
        if (!feedback) return null;
        const selected = state.selections[item.id];
        return <Card key={item.id} className="lesson-question">
          <h3>{index + 1}. {item.prompt}</h3>
          <p>{selected === undefined ? "Unanswered" : `Your answer: ${item.choices[selected]}`}</p>
          <p><strong>Correct answer: {item.choices[feedback.correctIndex]}</strong></p>
          <p>{feedback.explanation}</p>
        </Card>;
      })}
    </>}
  </section>;
}
