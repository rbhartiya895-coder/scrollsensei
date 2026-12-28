"use client";

import { useState } from "react";
import type { DuelView, playDuel } from "@/app/challenges/actions";
import { FlexButton } from "@/components/flex/flex-button";
import { PromotionModal } from "@/components/gamification/promotion-modal";
import { RankCard } from "@/components/gamification/rank-card";
import { ChapterBlitz } from "@/components/learning/chapter-blitz";
import { DuelRoom } from "@/components/learning/duel-room";
import { DailyProgress } from "@/components/profile/daily-progress";
import { SenseiCompanion, type SenseiMood } from "@/components/sensei/sensei-companion";
import { Button } from "@/components/ui/button";
import ranks from "@/config/ranks.json";
import { getRankProgress } from "@/config/rank-progress";
import { CodexFixtures } from "./codex-fixtures";
import type { LessonQuestion } from "@/lib/lessons/contracts";
import { gradeSample, sampleBlitz } from "@/lib/lessons/sample-rounds";

const startElo = 120;
const rivalElo = 460;
const moods: SenseiMood[] = ["idle", "think", "happy", "oops", "panic", "hype", "sensei"];

/** Stands in for the server. Every value here is made up, including fields the real duel does not send yet. */
function sampleDuel(questions: LessonQuestion[], elo: number, onAward: (award: number) => void): typeof playDuel {
  let deadline = 0, position = 0;
  const mine: boolean[] = [];
  const theirs = [true, false, true, false, false];
  let state: DuelView["state"] = "accepted";
  return async (_id, input) => {
    if (input.action === "start") { state = "active"; deadline = Date.now() + 60_000; }
    if (input.action === "answer" && state === "active") {
      const asked = Date.now();
      const { correctIndex } = await gradeSample(questions[position].id, input.choice);
      mine.push(correctIndex === input.choice);
      position++;
      deadline += Date.now() - asked;
    }
    const score = mine.filter(Boolean).length, otherScore = theirs.filter(Boolean).length;
    const award = score > otherScore ? 60 : score === otherScore ? 0 : 15;
    if (state === "active" && (position === questions.length || Date.now() >= deadline)) { state = "completed"; onAward(award); }
    const base = { state, host: "Sample Meera", opponent: "Sample Meera", guest: "Sample Player", isHost: false, hostElo: rivalElo, opponentElo: elo };
    if (state === "active") return { duel: { ...base, deadline: new Date(deadline).toISOString(), serverTime: new Date().toISOString(),
      otherPace: [3, 7, 12, 18, 25], position, prompt: questions[position].prompt, options: questions[position].choices } };
    if (state === "completed") return { duel: { ...base, score, otherScore, award, previousElo: elo, totalElo: elo + award, eloHistory: "settlement",
      rounds: { mine: questions.map((_, index) => mine[index] ?? null), theirs } } };
    return { duel: base };
  };
}

export function MotionLab({ questions, takeaways }: { questions: LessonQuestion[]; takeaways: string[] }) {
  const [elo, setElo] = useState(startElo);
  const [mood, setMood] = useState<SenseiMood>("idle");
  const [foxRank, setFoxRank] = useState("E");
  const [rankUp, setRankUp] = useState({ number: 0, rank: 0 });
  const newBlitz = () => sampleBlitz(questions, (correct, left) => {
    const basePoints = correct * 20, speedBonus = correct >= 3 ? left : 0, perfectBonus = correct === 5 ? 25 : 0;
    const earnedElo = Math.round((basePoints + speedBonus + perfectBonus) * 1.15);
    setElo(startElo + earnedElo);
    return { basePoints, speedBonus, perfectBonus, multiplier: 1.15, earnedElo, previousElo: startElo, totalElo: startElo + earnedElo };
  });
  const newDuel = (from: number) => sampleDuel(questions, from, (award) => setElo(from + award));
  const [blitz, setBlitz] = useState(() => ({ number: 0, play: newBlitz() }));
  const [duel, setDuel] = useState(() => ({ number: 0, play: newDuel(startElo) }));

  return <main id="main-content" className="shell lesson-page" tabIndex={-1}>
    <h1>Motion lab</h1>
    <p>Sample data for local review. Scores, Elo and opponents here are made up and nothing is saved.</p>
    <Button onClick={() => { setElo(startElo); setBlitz({ number: blitz.number + 1, play: newBlitz() }); setDuel({ number: duel.number + 1, play: newDuel(startElo) }); }}>Restart both rounds</Button>
    <h2>Player progress</h2>
    <RankCard {...getRankProgress(elo)} elo={elo} streakDays={3} />
    <h2>Fox evolution</h2>
    <div className="action-row">{ranks.slice(1).map(({ rank }, index) => <Button key={rank} onClick={() => setRankUp({ number: rankUp.number + 1, rank: index + 1 })}>{ranks[index].rank} to {rank}</Button>)}</div>
    {rankUp.rank > 0 && <PromotionModal key={rankUp.number} previousElo={ranks[rankUp.rank].minElo - 1} totalElo={ranks[rankUp.rank].minElo} />}
    <h2>Chapter Blitz</h2>
    <ChapterBlitz key={`blitz-${blitz.number}`} lessonId="motion-lab" questions={questions} request={blitz.play} />
    <h2>Friend duel</h2>
    <DuelRoom key={`duel-${duel.number}`} id="motion-lab" play={duel.play} onRematch={() => setDuel({ number: duel.number + 1, play: newDuel(elo) })} />
    <CodexFixtures takeaways={takeaways} />
    <h2>Flex Cards</h2>
    <div className="action-row">
      <FlexButton label="Rank" card={{ kind: "rank", rank: "D", title: "Page Flipper", elo: 321, promoted: true, theme: "Ink Manga" }} />
      <FlexButton label="Duel" card={{ kind: "duel", score: 5, otherScore: 2, elo: 60, foxRank: "B" }} />
      <FlexButton label="Blitz" card={{ kind: "blitz", correct: 5, seconds: 25, elo: 201, foxRank: "C" }} />
      <FlexButton label="Streak" card={{ kind: "streak", days: 7, shields: 1, longest: 9, foxRank: "A" }} />
      <FlexButton label="S-Rank" card={{ kind: "rank", rank: "S", title: "Grand Sensei", elo: 1984, promoted: true }} />
    </div>
    <DailyProgress shields={1} progress={{ done: true, streak: 3, achievements: [
      { name: "First Chapter", description: "Complete a qualifying activity.", earned: true },
      { name: "Three-Day Reader", description: "Reach a three-day streak.", earned: true },
      { name: "Perfect Blitz", description: "Get all five answers right and finish before time runs out.", earned: false },
    ] }} />
    <h2>Sensei moods</h2>
    <SenseiCompanion mood={mood} rank={foxRank} line={`This is “${mood}”.`} />
    <div className="learning-modes">{moods.map((item) => <Button key={item} variant={item === mood ? "raised" : "quiet"}
      aria-pressed={item === mood} onClick={() => setMood(item)}>{item}</Button>)}</div>
    <div className="learning-modes">{ranks.map(({ rank }) => <Button key={rank} variant={rank === foxRank ? "raised" : "quiet"}
      aria-pressed={rank === foxRank} onClick={() => setFoxRank(rank)}>{rank}-Rank fox</Button>)}</div>
  </main>;
}
