"use client";

import { ArrowLeft, ArrowRight, Flame, Zap } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { PromotionModal } from "@/components/gamification/promotion-modal";
import { RankProgress } from "@/components/gamification/rank-progress";
import { useLanguage, useText } from "@/components/i18n/language-provider";
import { Burst } from "@/components/motion/burst";
import { CountUp } from "@/components/motion/count-up";
import { SenseiCompanion } from "@/components/sensei/sensei-companion";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getRankProgress } from "@/config/rank-progress";
import type { InterfaceText } from "@/config/ui-text";
import type { AnswerFeedback, ChapterReward, LessonQuestion, LessonView } from "@/lib/lessons/contracts";
import { AnswerOption } from "./quiz-parts";

const answerXp = 10;

function comboTier(combo: number, text: InterfaceText["practice"]) {
  if (combo >= 5) return { tier: "sensei", label: text.combo.sensei } as const;
  if (combo >= 3) return { tier: "fire", label: combo === 4 ? text.comboFour : text.combo.fire } as const;
  if (combo === 2) return { tier: "warm", label: text.combo.warm } as const;
  return null;
}

const isCorrect = (answer?: AnswerFeedback) => Boolean(answer) && answer!.correctIndex === answer!.selectedIndex;

function Question({ answerUrl, question, number, total, answer, justAnswered, combo, onAnswered, onMove, language }: {
  answerUrl: string; question: LessonQuestion; number: number; total: number; answer?: AnswerFeedback;
  justAnswered: boolean; combo: number; onAnswered: (id: string, answer: AnswerFeedback) => void;
  onMove: (step: 1 | -1) => void; language?: string;
}) {
  const { practice: text, quiz, sensei } = useText();
  const [selected, setSelected] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const next = useRef<HTMLButtonElement>(null);
  const correct = isCorrect(answer);
  const lines = correct ? sensei.correct : sensei.wrong;
  const streak = answer && correct ? comboTier(combo, text) : null;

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
      setError(reason instanceof Error && reason.name === "Error" && reason.message ? reason.message : text.failed);
    } finally {
      setPending(false);
    }
  }

  function result(index: number) {
    if (!answer) return undefined;
    if (index === answer.selectedIndex) return correct ? "correct" : "wrong";
    return index === answer.correctIndex ? "missed" : undefined;
  }

  return <Card as="article" className="lesson-question quiz-card" data-fresh={justAnswered} data-combo={streak?.tier}>
    <div className="quiz-card-top">
      <p className="section-label">{quiz.question(number, total)}, {quiz.difficulty[question.difficulty] ?? question.difficulty}</p>
      {streak && <p className="combo-chip" data-tier={streak.tier} key={combo}><Flame size={16} aria-hidden="true" /> {streak.label}</p>}
    </div>
    <form onSubmit={submit} aria-busy={pending}>
      <fieldset disabled={pending || Boolean(answer)}>
        <legend lang={language}>{question.prompt}</legend>
        {question.choices.map((choice, index) => <AnswerOption key={index} index={index} language={language}
          result={result(index)} checked={(answer?.selectedIndex ?? selected) === index}
          onChange={() => setSelected(index)} required>{choice}</AnswerOption>)}
      </fieldset>
      {!answer && <Button type="submit" className="quiz-check"
        disabled={pending || selected === null}>{pending ? text.checking : selected === null ? text.choose : text.check}</Button>}
    </form>
    {error && <p role="alert">{error}</p>}
    <SenseiCompanion mood={answer ? correct ? combo >= 5 ? "sensei" : combo >= 3 ? "hype" : "happy" : "oops" : pending ? "panic" : selected === null ? "idle" : "think"}
      line={answer ? lines[(number - 1) % lines.length] : sensei.start} />
    {answer && <div className="lesson-answer quiz-feedback" role="status" data-correct={correct}>
      <strong>{correct ? quiz.correct : <>
        {quiz.wrong}. <span lang={language}>{question.choices[answer.correctIndex]}</span>
      </>}</strong>
      {justAnswered && correct && <Burst />}
      <p>{answer.explanation}</p>
    </div>}
    <div className="quiz-moves">
      {number > 1 && <Button variant="quiet" onClick={() => onMove(-1)}><ArrowLeft size={18} aria-hidden="true" /> {text.previous}</Button>}
      <Button ref={next} variant={answer ? "raised" : "quiet"} className="quiz-next" onClick={() => onMove(1)}>
        {number === total ? text.see : answer ? text.next : text.skip} <ArrowRight size={18} aria-hidden="true" />
      </Button>
    </div>
  </Card>;
}

/** Arrives with the refreshed page after the fifth answer. A later visit shows the amount only. */
function ChapterElo({ reward, celebrate }: { reward: ChapterReward; celebrate: boolean }) {
  const { practice: text } = useText();
  const [settled, setSettled] = useState(false);
  const settle = useCallback(() => setSettled(true), []);
  const { earnedElo, previousElo } = reward;
  const totalElo = previousElo + earnedElo;
  const promoted = getRankProgress(previousElo).currentRank.rank !== getRankProgress(totalElo).currentRank.rank;
  return <>
    <p className="xp-total" role="status">+<CountUp value={earnedElo} from={celebrate ? 0 : earnedElo} delay={250} /> Elo</p>
    <p className="profile-help">{text.eloNote}</p>
    {celebrate && <RankProgress previousElo={previousElo} totalElo={totalElo} play onSettled={settle} />}
    {celebrate && promoted && settled && <PromotionModal previousElo={previousElo} totalElo={totalElo} />}
  </>;
}

function Results({ correct, answered, total, reward, celebrate, blitzHref, needsFresh, onOpen }: {
  reward?: ChapterReward | null;
  correct: number; answered: number; total: number; celebrate: boolean; blitzHref: string; needsFresh: boolean; onOpen: () => void;
}) {
  const { practice: text } = useText();
  const complete = answered === total;
  const xp = correct * answerXp;
  return <Card className="lesson-question quiz-card quiz-results">
    {celebrate && complete && correct > 0 && <Burst pieces={correct === total ? 20 : 12} spread={12} />}
    <SenseiCompanion mood={!complete ? "think" : correct === total ? "sensei" : correct * 2 >= total ? "happy" : "idle"} />
    <h3>{!complete ? text.left(total - answered) : correct === total ? text.perfect : text.done}</h3>
    <p className="quiz-score"><strong>{correct}</strong> {text.score(total)}</p>
    {complete && reward ? <ChapterElo reward={reward} celebrate={celebrate} /> : xp > 0 && <><p className="xp-total">+<CountUp value={xp} from={celebrate ? 0 : xp} delay={250} /> {text.xp}</p><p className="profile-help">{text.xpNote}</p></>}
    {complete && <><ButtonLink href={blitzHref} className="cta">{needsFresh ? text.pickBlitz : text.toBlitz} <ArrowRight size={19} aria-hidden="true" /></ButtonLink>
      {needsFresh && <p className="profile-help">{text.freshNote}</p>}</>}
    <Button variant={complete ? "quiet" : "raised"} onClick={onOpen}>{complete ? text.review : text.open}</Button>
  </Card>;
}

export function LessonQuiz({ lesson, answers, reward, language, answerUrl = `/api/lessons/${lesson.id}/answer` }: {
  lesson: LessonView; answers: Record<string, AnswerFeedback>; reward?: ChapterReward | null; answerUrl?: string; language?: string;
}) {
  const router = useRouter();
  const { language: interfaceLanguage } = useLanguage();
  const { practice: text, quiz } = useText();
  const demo = answerUrl === "/api/demo/answer";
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
  // The reward plays once, for a chapter finished on this visit.
  const [celebrated, setCelebrated] = useState(answered === total);

  useEffect(() => {
    if (answered !== total || wasComplete.current) return;
    wasComplete.current = true;
    if (!demo) router.refresh();
  }, [answered, total, demo, router]);

  useEffect(() => {
    if (!moved) return;
    deck.current?.focus({ preventScroll: true });
    deck.current?.scrollIntoView({ block: "nearest" });
  }, [position, moved]);

  function open(index: number) {
    setMoved(true);
    if (position === total && answered === total) setCelebrated(true);
    setDirection(index < position ? "back" : "forward");
    setLatest(null);
    setPosition(index);
  }

  let combo = 0;
  for (let index = position; index >= 0 && isCorrect(results[questions[index]?.id]); index--) combo++;
  const question = questions[position];

  return <section className="lesson-quiz" aria-labelledby="practice-title" lang={interfaceLanguage}>
    <div className="quiz-progress">
      <h2 id="practice-title">{text.title}</h2>
      <span>{text.answered(answered, total)}</span>
      <div className="quiz-progress-track" role="progressbar" aria-label={text.progress}
        aria-valuemin={0} aria-valuemax={total} aria-valuenow={answered}>
        <span style={{ "--completion": answered / total } as CSSProperties} />
      </div>
    </div>
    {!demo && answered === 0 && <p className="elo-tip"><Zap size={19} aria-hidden="true" /> <span>{text.eloFirst} <Link href={`/lessons/${lesson.id}/blitz`} prefetch={false}>{text.eloPlay}</Link></span></p>}
    <ol className="quiz-pips" aria-label={text.list}>
      {questions.map(({ id }, index) => {
        const answer = results[id];
        return <li key={id}><button type="button" aria-current={index === position ? "step" : undefined}
          data-result={answer ? isCorrect(answer) ? "correct" : "wrong" : undefined} onClick={() => open(index)}
          aria-label={`${quiz.question(index + 1, total)}${answer ? `, ${isCorrect(answer) ? quiz.correct : quiz.wrong}` : ""}`}>{index + 1}</button></li>;
      })}
    </ol>
    <div ref={deck} className="quiz-deck" tabIndex={-1} role="group" data-direction={direction}
      aria-label={question ? quiz.question(position + 1, total) : text.results}>
      {question ? <Question key={question.id} answerUrl={answerUrl} question={question} number={position + 1} total={total}
        language={language} answer={results[question.id]} justAnswered={latest === question.id} combo={combo}
        onMove={(step) => open(position + step)}
        onAnswered={(id, answer) => {
          setResults((current) => ({ ...current, [id]: answer }));
          setLatest(id);
        }} /> :
        <Results correct={correct} answered={answered} total={total} reward={reward} celebrate={moved && !celebrated} blitzHref={demo ? "/demo/blitz" : "/library"} needsFresh={!demo}
          onOpen={() => open(answered === total ? 0 : firstOpen(results))} />}
    </div>
  </section>;
}
