"use client";

import { ArrowLeft, ArrowRight, Flame } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Burst } from "@/components/motion/burst";
import { SenseiCompanion } from "@/components/sensei/sensei-companion";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import quotes from "@/config/sensei-quotes.json";
import type { AnswerFeedback, LessonQuestion, LessonView } from "@/lib/lessons/contracts";
import { AnswerOption } from "./quiz-parts";

const isCorrect = (answer?: AnswerFeedback) => Boolean(answer) && answer!.correctIndex === answer!.selectedIndex;

function Question({ answerUrl, question, number, total, answer, justAnswered, combo, onAnswered, onMove, language }: {
  answerUrl: string; question: LessonQuestion; number: number; total: number; answer?: AnswerFeedback;
  justAnswered: boolean; combo: number; onAnswered: (id: string, answer: AnswerFeedback) => void;
  onMove: (step: 1 | -1) => void; language?: string;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const next = useRef<HTMLButtonElement>(null);
  const correct = isCorrect(answer);
  const lines = correct ? quotes.reactions.correct : quotes.reactions.wrong;

  useEffect(() => {
    if (justAnswered) next.current?.focus();
  }, [justAnswered]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selected === null || pending || answer) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch(answerUrl, {
        method: "POST", cache: "no-store", headers: { "content-type": "application/json" },
        body: JSON.stringify({ questionId: question.id, choiceIndex: selected }),
        signal: AbortSignal.timeout(12_000),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message);
      onAnswered(question.id, body);
    } catch (reason) {
      setError(reason instanceof Error && reason.name === "Error" && reason.message ? reason.message : "Could not check your answer. Try again.");
    } finally {
      setPending(false);
    }
  }

  function result(index: number) {
    if (!answer) return undefined;
    if (index === answer.selectedIndex) return correct ? "correct" : "wrong";
    return index === answer.correctIndex ? "missed" : undefined;
  }

  return <Card as="article" className="lesson-question quiz-card" data-fresh={justAnswered}>
    <div className="quiz-card-top">
      <p className="section-label">Question {number} · {question.difficulty}</p>
      {combo > 1 && <p className="combo-chip" key={combo}><Flame size={16} aria-hidden="true" /> {combo} in a row</p>}
    </div>
    <form onSubmit={submit} aria-busy={pending}>
      <fieldset disabled={pending || Boolean(answer)}>
        <legend lang={language}>{question.prompt}</legend>
        {question.choices.map((choice, index) => <AnswerOption key={index} index={index} language={language}
          result={result(index)} checked={(answer?.selectedIndex ?? selected) === index}
          onChange={() => setSelected(index)} required>{choice}</AnswerOption>)}
      </fieldset>
      {!answer && <Button type="submit" className="quiz-check" variant={selected === null ? "quiet" : "raised"}
        disabled={pending || selected === null}>{pending ? "Checking…" : "Check answer"}</Button>}
    </form>
    {error && <p role="alert">{error}</p>}
    <SenseiCompanion mood={answer ? correct ? combo >= 3 ? "hype" : "happy" : "oops" : pending ? "panic" : selected === null ? "idle" : "think"}
      line={answer ? lines[(number - 1) % lines.length] : quotes.reactions.start} />
    {answer && <div className="lesson-answer quiz-feedback" role="status" data-correct={correct}>
      <strong>{correct ? "Correct" : <>
        Correct answer: <span lang={language}>{question.choices[answer.correctIndex]}</span>
      </>}</strong>
      {justAnswered && correct && <Burst />}
      <p>{answer.explanation}</p>
    </div>}
    <div className="quiz-moves">
      {number > 1 && <Button variant="quiet" onClick={() => onMove(-1)}><ArrowLeft size={18} aria-hidden="true" /> Previous</Button>}
      <Button ref={next} variant={answer ? "raised" : "quiet"} className="quiz-next" onClick={() => onMove(1)}>
        {number === total ? "See results" : answer ? "Next question" : "Skip for now"} <ArrowRight size={18} aria-hidden="true" />
      </Button>
    </div>
  </Card>;
}

function Results({ correct, answered, total, celebrate, onOpen }: {
  correct: number; answered: number; total: number; celebrate: boolean; onOpen: () => void;
}) {
  const complete = answered === total;
  return <Card className="lesson-question quiz-card quiz-results">
    {celebrate && complete && correct > 0 && <Burst pieces={correct === total ? 36 : 18} spread={13} />}
    <SenseiCompanion mood={!complete ? "think" : correct === total ? "hype" : correct * 2 >= total ? "happy" : "idle"} />
    <h3>{!complete ? `${total - answered} still to answer` : correct === total ? "Perfect round" : "Chapter practised"}</h3>
    <p className="quiz-score"><strong>{correct}</strong> of {total} correct</p>
    <Button onClick={onOpen}>{complete ? "Review answers" : "Go to the next unanswered question"}</Button>
  </Card>;
}

export function LessonQuiz({ lesson, answers, language, answerUrl = `/api/lessons/${lesson.id}/answer` }: {
  lesson: LessonView; answers: Record<string, AnswerFeedback>; answerUrl?: string; language?: string;
}) {
  const router = useRouter();
  const { questions } = lesson;
  const total = questions.length;
  const [results, setResults] = useState(answers);
  const [latest, setLatest] = useState<string | null>(null);
  const firstOpen = (current: typeof results) => {
    const open = questions.findIndex(({ id }) => !current[id]);
    return open < 0 ? total : open;
  };
  const [position, setPosition] = useState(() => firstOpen(answers));
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const deck = useRef<HTMLDivElement>(null);
  const [moved, setMoved] = useState(false);
  const answered = questions.filter(({ id }) => results[id]).length;
  const correct = questions.filter(({ id }) => isCorrect(results[id])).length;
  const wasComplete = useRef(answered === total);

  useEffect(() => {
    if (answered !== total || wasComplete.current) return;
    wasComplete.current = true;
    if (answerUrl !== "/api/demo/answer") router.refresh();
  }, [answered, total, answerUrl, router]);

  useEffect(() => {
    if (!moved) return;
    deck.current?.focus({ preventScroll: true });
    deck.current?.scrollIntoView({ block: "nearest" });
  }, [position, moved]);

  function open(index: number) {
    setMoved(true);
    setDirection(index < position ? "back" : "forward");
    setLatest(null);
    setPosition(index);
  }

  let combo = 0;
  for (let index = position; index >= 0 && isCorrect(results[questions[index]?.id]); index--) combo++;
  const question = questions[position];

  return <section className="lesson-quiz" aria-labelledby="practice-title">
    <div className="quiz-progress">
      <h2 id="practice-title">Practice questions</h2>
      <span>{answered} / {total} answered</span>
      <div className="quiz-progress-track" role="progressbar" aria-label="Questions answered"
        aria-valuemin={0} aria-valuemax={total} aria-valuenow={answered}>
        <span style={{ "--completion": answered / total } as CSSProperties} />
      </div>
    </div>
    <ol className="quiz-pips" aria-label="Questions">
      {questions.map(({ id }, index) => {
        const answer = results[id];
        return <li key={id}><button type="button" aria-current={index === position ? "step" : undefined}
          data-result={answer ? isCorrect(answer) ? "correct" : "wrong" : undefined} onClick={() => open(index)}
          aria-label={`Question ${index + 1}, ${answer ? isCorrect(answer) ? "correct" : "incorrect" : "unanswered"}`}>{index + 1}</button></li>;
      })}
    </ol>
    <div ref={deck} className="quiz-deck" tabIndex={-1} role="group" data-direction={direction}
      aria-label={question ? `Question ${position + 1} of ${total}` : "Practice results"}>
      {question ? <Question key={question.id} answerUrl={answerUrl} question={question} number={position + 1} total={total}
        language={language} answer={results[question.id]} justAnswered={latest === question.id} combo={combo}
        onMove={(step) => open(position + step)}
        onAnswered={(id, answer) => {
          setResults((current) => ({ ...current, [id]: answer }));
          setLatest(id);
        }} /> :
        <Results correct={correct} answered={answered} total={total} celebrate={moved}
          onOpen={() => open(answered === total ? 0 : firstOpen(results))} />}
    </div>
  </section>;
}
