"use client";

import { useState } from "react";
import type { DuelView, playDuel } from "@/app/challenges/actions";
import { RankCard } from "@/components/gamification/rank-card";
import { ChapterBlitz } from "@/components/learning/chapter-blitz";
import { DuelRoom } from "@/components/learning/duel-room";
import { DailyProgress } from "@/components/profile/daily-progress";
import { SenseiCompanion, type SenseiMood } from "@/components/sensei/sensei-companion";
import { Button } from "@/components/ui/button";
import { getRankProgress } from "@/config/rank-progress";
import type { BlitzAction } from "@/lib/lessons/blitz";
import type { AnswerFeedback, LessonQuestion } from "@/lib/lessons/contracts";

const samplePreviousElo = 120;
const moods: SenseiMood[] = ["idle", "think", "happy", "oops", "panic", "hype"];

async function grade(questionId: string, choiceIndex: number): Promise<AnswerFeedback> {
  const response = await fetch("/api/demo/answer", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ questionId, choiceIndex }),
  });
  if (!response.ok) throw new Error("The demo grader did not respond.");
  return response.json();
}

/** Stands in for the Blitz API in this browser tab. Real rounds are timed and scored on the server. */
function sampleBlitz(questions: LessonQuestion[]) {
  let deadline = 0;
  const selections: Record<string, number> = {};
  return async (_endpoint: string, action?: BlitzAction) => {
    if (action?.action === "start") deadline = Date.now() + 60_000;
    if (action?.action === "save") selections[action.questionId] = action.choiceIndex;
    if (!deadline) return { state: "ready" };
    const timing = { selections: { ...selections }, deadline: new Date(deadline).toISOString(), serverTime: new Date().toISOString() };
    const left = Math.max(0, Math.floor((deadline - Date.now()) / 1000));
    if (action?.action !== "finish" && left > 0) return { state: "active", ...timing };
    const graded = await Promise.all(questions.map(async ({ id }) => [id, await grade(id, selections[id] ?? 0)] as const));
    const correct = graded.filter(([id, { correctIndex }]) => selections[id] === correctIndex).length;
    const basePoints = correct * 20, speedBonus = correct >= 3 ? left : 0, perfectBonus = correct === 5 ? 25 : 0;
    const earnedElo = Math.round((basePoints + speedBonus + perfectBonus) * 1.15);
    return {
      state: "finished", ...timing, correct, remainingSeconds: left, timedOut: left === 0,
      review: Object.fromEntries(graded.map(([id, { correctIndex, explanation }]) => [id, { correctIndex, explanation }])),
      reward: { basePoints, speedBonus, perfectBonus, multiplier: 1.15, earnedElo, previousElo: samplePreviousElo, totalElo: samplePreviousElo + earnedElo },
    };
  };
}

function sampleDuel(questions: LessonQuestion[]): typeof playDuel {
  let deadline = 0, position = 0, score = 0;
  let state: DuelView["state"] = "accepted";
  return async (_id, input) => {
    if (input.action === "start") { state = "active"; deadline = Date.now() + 60_000; }
    if (input.action === "answer" && state === "active") {
      const feedback = await grade(questions[position].id, input.choice);
      if (feedback.correctIndex === input.choice) score++;
      position++;
    }
    if (state === "active" && (position === questions.length || Date.now() >= deadline)) state = "completed";
    const base = { state, host: "Sample Meera", opponent: "You", isHost: false };
    if (state === "active") return { duel: { ...base, deadline: new Date(deadline).toISOString(), serverTime: new Date().toISOString(),
      position, prompt: questions[position].prompt, options: questions[position].choices } };
    if (state === "completed") return { duel: { ...base, score, otherScore: 3, award: score > 3 ? 60 : score === 3 ? 0 : 15 } };
    return { duel: base };
  };
}

export function MotionLab({ questions }: { questions: LessonQuestion[] }) {
  const [round, setRound] = useState(0);
  const [blitz, setBlitz] = useState(() => sampleBlitz(questions));
  const [duel, setDuel] = useState(() => sampleDuel(questions));
  const [mood, setMood] = useState<SenseiMood>("idle");
  const { currentRank, nextRank } = getRankProgress(samplePreviousElo);

  function restart() {
    setBlitz(() => sampleBlitz(questions));
    setDuel(() => sampleDuel(questions));
    setRound((current) => current + 1);
  }

  return <main id="main-content" className="shell lesson-page" tabIndex={-1}>
    <h1>Motion lab</h1>
    <p>Sample data for local review. Scores, Elo and opponents here are made up and nothing is saved.</p>
    <Button onClick={restart}>Restart both rounds</Button>
    <h2>Chapter Blitz</h2>
    <ChapterBlitz key={`blitz-${round}`} lessonId="motion-lab" questions={questions} request={blitz} />
    <h2>Friend duel</h2>
    <DuelRoom key={`duel-${round}`} id="motion-lab" play={duel} />
    <h2>Player progress</h2>
    <RankCard {...{ currentRank, nextRank }} elo={samplePreviousElo} streakDays={3} />
    <DailyProgress shields={1} progress={{ done: true, streak: 3, achievements: [
      { name: "First Chapter", description: "Complete a qualifying activity.", earned: true },
      { name: "Three-Day Reader", description: "Reach a three-day streak.", earned: true },
      { name: "Perfect Blitz", description: "Get all five answers right and finish before time runs out.", earned: false },
    ] }} />
    <h2>Sensei moods</h2>
    <SenseiCompanion mood={mood} line={`This is “${mood}”.`} />
    <div className="learning-modes">{moods.map((item) => <Button key={item} variant={item === mood ? "raised" : "quiet"}
      aria-pressed={item === mood} onClick={() => setMood(item)}>{item}</Button>)}</div>
  </main>;
}
