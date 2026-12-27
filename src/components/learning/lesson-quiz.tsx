"use client";

import { Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type CSSProperties, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { AnswerFeedback, LessonQuestion, LessonView } from "@/lib/lessons/contracts";

function Question({ answerUrl, question, number, initialAnswer, onAnswered, language }: {
  answerUrl: string; question: LessonQuestion; number: number; initialAnswer?: AnswerFeedback;
  onAnswered: (id: string) => void; language?: string;
}) {
  const [answer, setAnswer] = useState(initialAnswer);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const selection = new FormData(event.currentTarget).get("choice");
    if (selection === null || pending || answer) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch(answerUrl, {
        method: "POST", cache: "no-store", headers: { "content-type": "application/json" },
        body: JSON.stringify({ questionId: question.id, choiceIndex: Number(selection) }),
        signal: AbortSignal.timeout(12_000),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message);
      setAnswer(body);
      onAnswered(question.id);
    } catch (reason) {
      setError(reason instanceof Error && reason.name === "Error" && reason.message ? reason.message : "Could not check your answer. Try again.");
    } finally {
      setPending(false);
    }
  }

  return <Card as="article" className="lesson-question">
    <p className="section-label">Question {number} · {question.difficulty}</p>
    <form onSubmit={submit} aria-busy={pending}>
      <fieldset disabled={pending || Boolean(answer)}>
        <legend lang={language}>{question.prompt}</legend>
        {question.choices.map((choice, index) => <label key={index}>
          <input type="radio" name="choice" value={index} defaultChecked={initialAnswer?.selectedIndex === index} required /> <span lang={language}>{choice}</span>
        </label>)}
      </fieldset>
      {!answer && <Button type="submit" variant="quiet" disabled={pending}>{pending ? "Checking…" : "Check answer"}</Button>}
    </form>
    {error && <p role="alert">{error}</p>}
    {answer && <div className="lesson-answer quiz-feedback" role="status"
      data-celebrate={!initialAnswer && answer.correctIndex === answer.selectedIndex}>
      <strong>{answer.correctIndex === answer.selectedIndex ? "Correct" : <>
        Correct answer: <span lang={language}>{question.choices[answer.correctIndex]}</span>
      </>}</strong>
      {!initialAnswer && answer.correctIndex === answer.selectedIndex && <Sparkles className="quiz-sparkles" size={24} aria-hidden="true" />}
      <p>{answer.explanation}</p>
    </div>}
  </Card>;
}

export function LessonQuiz({ lesson, answers, language, answerUrl = `/api/lessons/${lesson.id}/answer` }: {
  lesson: LessonView; answers: Record<string, AnswerFeedback>; answerUrl?: string; language?: string;
}) {
  const router = useRouter();
  const [answered, setAnswered] = useState(() => new Set(Object.keys(answers)));
  function rememberAnswer(id: string) {
    if (answerUrl !== "/api/demo/answer" && !answered.has(id) && answered.size + 1 === lesson.questions.length) {
      router.refresh();
    }
    setAnswered((current) => new Set(current).add(id));
  }
  return <section className="lesson-quiz" aria-labelledby="practice-title">
    <div className="quiz-progress">
      <h2 id="practice-title">Practice questions</h2>
      <span>{answered.size} / {lesson.questions.length} answered</span>
      <div className="quiz-progress-track" role="progressbar" aria-label="Questions answered"
        aria-valuemin={0} aria-valuemax={lesson.questions.length} aria-valuenow={answered.size}>
        <span style={{ "--completion": answered.size / lesson.questions.length } as CSSProperties} />
      </div>
    </div>
    {lesson.questions.map((question, index) => <Question key={question.id} answerUrl={answerUrl} question={question}
      number={index + 1} language={language} initialAnswer={answers[question.id]} onAnswered={rememberAnswer} />)}
  </section>;
}
