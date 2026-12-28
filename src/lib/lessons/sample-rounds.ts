import type { BlitzAction } from "./blitz";
import type { AnswerFeedback, LessonQuestion } from "./contracts";

export async function gradeSample(questionId: string, choiceIndex: number): Promise<AnswerFeedback> {
  const response = await fetch("/api/demo/answer", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ questionId, choiceIndex }),
  });
  if (!response.ok) throw new Error("The demo round could not be checked. Try again.");
  return response.json();
}

type SampleReward = (correct: number, secondsLeft: number) => unknown;

/** Runs a Blitz in this browser tab with the public demo questions. Nothing is saved and no Elo is given. */
export function sampleBlitz(questions: LessonQuestion[], reward: SampleReward = () => null) {
  let deadline = 0;
  const feedback: Record<string, AnswerFeedback> = {};
  return async (_endpoint: string, action?: BlitzAction) => {
    if (action?.action === "start") deadline = Date.now() + 60_000;
    if (!deadline) return { state: "ready" };
    if (action?.action === "save" && !feedback[action.questionId] && Date.now() < deadline) {
      const asked = Date.now();
      feedback[action.questionId] = await gradeSample(action.questionId, action.choiceIndex);
      // The clock rests while an answer is checked, plus the short right or wrong flash.
      deadline += Date.now() - asked + 260;
    }
    const answered = Object.entries(feedback);
    const timing = {
      selections: Object.fromEntries(answered.map(([id, { selectedIndex }]) => [id, selectedIndex])),
      deadline: new Date(deadline).toISOString(), serverTime: new Date().toISOString(),
    };
    const left = Math.min(60, Math.max(0, Math.floor((deadline - Date.now()) / 1000)));
    if (action?.action !== "finish" && Date.now() < deadline) return {
      state: "active", ...timing,
      verdicts: Object.fromEntries(answered.map(([id, { selectedIndex, correctIndex }]) => [id, selectedIndex === correctIndex])),
    };
    const review = Object.fromEntries(await Promise.all(questions.map(async ({ id }) => {
      const { correctIndex, explanation } = feedback[id] ?? await gradeSample(id, 0);
      return [id, { correctIndex, explanation }] as const;
    })));
    const correct = answered.filter(([, { selectedIndex, correctIndex }]) => selectedIndex === correctIndex).length;
    return { state: "finished", ...timing, correct, remainingSeconds: left, timedOut: left === 0, review, reward: reward(correct, left) };
  };
}
