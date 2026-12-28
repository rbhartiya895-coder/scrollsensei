import assert from "node:assert/strict";
import { test } from "node:test";
import { recallReviewRequest } from "../src/lib/lessons/review-contracts";
import { recommendRecallReview } from "../src/lib/sarvam/prism-review";

const lesson = {
  title: "Read every morning",
  topic: "Reading routines",
  takeaways: ["Read one page.", "Use an existing cue.", "Track effort."],
  questions: [{ correct_index: 0 }],
};

test("requires a bounded transcript and language without accepting another owner's ID", () => {
  assert.equal(recallReviewRequest.safeParse({ transcript: "मुझे हर सुबह थोड़ा पढ़ना चाहिए।", language: "hi" }).success, true);
  for (const input of [
    { transcript: "short", language: "en" },
    { transcript: "a".repeat(1_201), language: "en" },
    { transcript: "I tried a morning habit.", language: "en", ownerId: "other" },
    { transcript: "I tried a morning habit.", language: "xx" },
  ]) assert.equal(recallReviewRequest.safeParse(input).success, false);
});

test("validates Prism output and gives targeted advice only above the raw probability threshold", async (t) => {
  const keyBefore = process.env.SARVAM_API_KEY;
  process.env.SARVAM_API_KEY = "fixture-key";
  t.after(() => {
    if (keyBefore === undefined) delete process.env.SARVAM_API_KEY;
    else process.env.SARVAM_API_KEY = keyBefore;
  });

  const input = { transcript: "Read one page, skip any cue, and track effort.", language: "en" } as const;
  const probabilities = { first: 0.02, second: 0.94, third: 0.02, general: 0.02 };
  let choice = "second";
  let status = 200;
  const fetch = t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "https://api.sarvam.ai/v2/systemone");
    const request = JSON.parse(String(init.body));
    assert.equal(request.model, "sarvam-prism");
    assert.deepEqual(request.state, {
      chapter_title: lesson.title, topic: lesson.topic, takeaways: lesson.takeaways,
      recall_language: input.language, learner_recall: input.transcript,
    });
    assert.deepEqual(Object.keys(request.questions), ["next_review"]);
    return Response.json({
      model: "sarvam-prism", answers: { next_review: { type: "choice", choice, confidence: 1, probabilities } },
      usage: { input_tokens: 101 },
    }, { status });
  });

  const targeted = await recommendRecallReview(lesson, input);
  assert.deepEqual(targeted, { review: { mode: "targeted", takeawayIndex: 1 }, inputTokens: 101 });

  probabilities.second = 0.85;
  probabilities.general = 0.11;
  assert.deepEqual((await recommendRecallReview(lesson, input)).review, { mode: "general" });

  choice = "first";
  await assert.rejects(recommendRecallReview(lesson, input), { code: "invalid_response" });
  status = 429;
  await assert.rejects(recommendRecallReview(lesson, input), { code: "rate_limit" });
  assert.equal(fetch.mock.callCount(), 4);
});
