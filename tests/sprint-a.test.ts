import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import localizedAudio from "../src/config/demo-localized-audio.json";
import { narrationAudioSchema } from "../src/lib/audio/contracts";
import { readPcm, sampleRate, writeWav } from "../src/lib/audio/wav";
import { demoLesson, gradeDemoQuestion, localizedDemoLessons } from "../src/lib/lessons/demo";
import { hasLessonScript, lessonLanguageCodes } from "../src/lib/lessons/languages";
import { mergeNarration } from "../src/lib/lessons/merge-narration";
import { sentences } from "../src/lib/lessons/sentences";
import { cachedTranslation, translateLesson, translationKey } from "../src/lib/lessons/translation";
import { coachRecall, readVoiceRecording } from "../src/lib/lessons/voice-server";
import { SarvamError } from "../src/lib/sarvam/client";
import { dictateModel, recallModel, transcribeVoice } from "../src/lib/sarvam/sprint-rest";
import { profileUpdateSchema } from "../src/lib/schemas/profile";

test("all 11 bundled lessons include translated reading and preserve the original grading map", () => {
  assert.equal(lessonLanguageCodes.length, 11);
  for (const language of lessonLanguageCodes) {
    const view = localizedDemoLessons[language];
    assert.ok(profileUpdateSchema.safeParse({ preferred_language: language }).success);
    assert.equal(view.narration.length, 4);
    assert.equal(view.takeaways.length, 3);
    assert.equal(view.questions.length, 5);
    assert.ok([...view.narration.map(({ text }) => text), ...view.takeaways, view.practicalAction]
      .every((value) => hasLessonScript(language, value)));
    for (const [index, question] of view.questions.entries()) {
      assert.deepEqual(Object.keys(question), ["id", "difficulty", "prompt", "choices"]);
      assert.equal(question.id, demoLesson.questions[index].id);
      assert.equal(new Set(question.choices).size, 4);
      const graded = gradeDemoQuestion(question.id, 0);
      assert.ok(graded && typeof question.choices[graded.correctIndex] === "string");
    }
  }
  assert.ok(profileUpdateSchema.safeParse({ preferred_language: "hinglish" }).success);
  assert.equal(profileUpdateSchema.safeParse({ preferred_language: "fr" }).success, false);
});

test("all 11 demo languages have playable narration matching the translated segment timings", () => {
  assert.deepEqual(Object.keys(localizedAudio).sort(), [...lessonLanguageCodes].sort());
  for (const language of lessonLanguageCodes) {
    const metadata = narrationAudioSchema.parse(localizedAudio[language]);
    const pcm = readPcm(readFileSync(`public/audio/bookmark-for-tomorrow-${language}.wav`));
    assert.equal(metadata.duration, pcm.length / (2 * sampleRate));
    assert.equal(metadata.segmentStarts.length, localizedDemoLessons[language].narration.length);
    assert.ok(metadata.waveform.some((level) => level > 0));
  }
});

const merged = ["Meera chose one evening moment and opened her book after putting the tea cup in the sink.", "On busy days she read a single paragraph and wrote a few words on her bookmark for tomorrow."];

test("translation validates native narration and preserves option positions under concurrent provider calls", async () => {
  let active = 0;
  let peak = 0;
  const view = await translateLesson(demoLesson, "ta", async (text) => {
    active++;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setImmediate(resolve));
    active--;
    return `தமிழ் ${text}`;
  }, async () => merged);
  // Both halves of a bilingual lesson become one explanation, which can be shorter.
  assert.deepEqual(view.narration, merged.map((text) => ({ language: "ta", text: `தமிழ் ${text}` })));
  assert.equal(peak, 4);
  assert.deepEqual(view.questions.map(({ id, choices }) => [id, choices]), demoLesson.questions.map(({ id, choices }) =>
    [id, choices.map((choice) => `தமிழ் ${choice}`)]));
  assert.deepEqual(view, cachedTranslation(demoLesson, view, "ta"));
  const malformed = structuredClone(view);
  malformed.questions[0].choices.fill("ஒரே விடை");
  assert.throws(() => cachedTranslation(demoLesson, malformed, "ta"), { code: "invalid_response" });
  assert.notEqual(translationKey(demoLesson, "ta"), translationKey(demoLesson, "bn"));
  assert.notEqual(translationKey(demoLesson, "ta"), translationKey({ ...demoLesson, title: "New title" }, "ta"));
});

test("an English translation merges both halves, pays only for other Hindi text and refuses text that stayed Hindi", async () => {
  const sent: string[] = [];
  const view = await translateLesson(demoLesson, "en", async (text) => { sent.push(text); return `Now in English, part ${sent.length}.`; }, async () => merged);
  assert.deepEqual(view.narration, merged.map((text) => ({ language: "en", text })));
  assert.ok(sent.every((text) => /[\u0900-\u097f]/.test(text)));
  assert.deepEqual(cachedTranslation(demoLesson, view, "en"), view);
  await assert.rejects(translateLesson(demoLesson, "en", async (text) => text, async () => ["यह अब भी हिंदी में है।", "यह भी।"]), { code: "invalid_response" });
  // Only a bilingual lesson may come back with fewer passages.
  const english = { ...demoLesson, narration: demoLesson.narration.map(({ text }) => ({ language: "en" as const, text })) };
  assert.throws(() => cachedTranslation(english, view, "en"), { code: "invalid_response" });
});

test("merged narration covers every passage once and retries only malformed replies", async () => {
  const passages = demoLesson.narration.slice(0, 4);
  const answer = (narration: unknown) => ({ model: "sarvam-105b", content: JSON.stringify({ narration }), usage: undefined });
  const [first, second] = [`${merged[0]} She had kept the novel on the table beside her chair since Monday.`, `${merged[1]} A short note was enough to find her place again the next night.`];
  const good = [{ from: [1, 2], text: first }, { from: [3, 4], text: second }];
  for (const bad of [[{ from: [1, 2], text: first }, { from: [3], text: second }], [{ from: [1, 2], text: first }, { from: [3, 4], text: first }],
    [{ from: [1, 2], text: "..." }, { from: [3, 4], text: "..." }], [{ from: [1, 2], text: first }, { from: [3, 4], text: passages[1].text }]]) {
    let calls = 0;
    const result = await mergeNarration(passages, AbortSignal.timeout(5_000), async () => answer(calls++ ? good : bad));
    assert.deepEqual([calls, result], [2, [first, second]]);
  }
  let calls = 0;
  await assert.rejects(mergeNarration(passages, AbortSignal.timeout(5_000), async () => { calls++; return answer([]); }), { code: "invalid_response" });
  assert.equal(calls, 3);
  calls = 0;
  await assert.rejects(mergeNarration(passages, AbortSignal.timeout(5_000), async () => { calls++; throw new SarvamError("quota"); }), { code: "quota" });
  assert.equal(calls, 1);
});

test("recall feedback speaks to the reader and hides its working list", async () => {
  const replies = [
    { said: ["reading daily"], understood: "The user understood daily reading.", nextStep: "Ask the user to pick a cue." },
    { said: ["reading daily"], understood: "You said to read every day.", nextStep: "Next, pick a moment you already have each day." },
  ];
  let calls = 0;
  const feedback = await coachRecall(demoLesson, "Read daily.", "en", async ({ messages }) => {
    assert.match(String(messages[1].content), /"transcript":"Read daily\."/);
    return { model: "sarvam-105b", content: JSON.stringify(replies[calls++]), usage: undefined };
  });
  assert.deepEqual([calls, feedback], [2, { understood: replies[1].understood, nextStep: replies[1].nextStep }]);
});

test("sentences keep titles and numbered abbreviations whole", () => {
  const text = "A regular named Mr. Joshi asked how. Dr. Rao paid Rs. 20 at No. 5. The answer was no. She left.";
  assert.deepEqual(sentences(text).map((part) => part.trim()), ["A regular named Mr. Joshi asked how.", "Dr. Rao paid Rs. 20 at No. 5.", "The answer was no.", "She left."]);
  assert.equal(sentences(text).join(""), text);
});

test("voice intake requires bounded PCM speech and sends canonical WAV to the provider", async () => {
  const pcm = new Uint8Array(writeWav([Buffer.alloc(16000)]));
  const request = (body: Uint8Array<ArrayBuffer>) => new Request("http://localhost/voice", {
    method: "POST", headers: { "content-type": "audio/wav" }, body,
  });
  assert.equal((await readVoiceRecording(request(pcm))).size, pcm.length);
  await assert.rejects(readVoiceRecording(request(new Uint8Array(44))), { status: 422 });
  await assert.rejects(readVoiceRecording(request(new Uint8Array(800_045))), { status: 413 });
});

test("Saaras and Dictate use distinct documented endpoints and Odia codes", async () => {
  const oldFetch = globalThis.fetch;
  const previousKey = process.env.SARVAM_API_KEY;
  process.env.SARVAM_API_KEY = "fixture-test-key";
  const calls: Array<{ url: string; options: RequestInit }> = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), options: options! });
    const data = String(url).endsWith("/v2/dictate") ?
      { transcript: "um, one page", text: "One page.", degraded: null, model: dictateModel } : { transcript: "um, one page" };
    return Response.json(data);
  };
  try {
    const audio = new Blob(["fixture"], { type: "audio/wav" });
    assert.equal((await transcribeVoice("recall", audio, undefined, "or")).transcript, "um, one page");
    assert.equal((await transcribeVoice("dictate", audio, undefined, "or")).text, "One page.");
    assert.deepEqual(calls.map(({ url, options }) => [url, options.redirect, (options.body as FormData).get("model"),
      (options.body as FormData).get("language_code"), (options.body as FormData).get("style")]), [
      ["https://api.sarvam.ai/speech-to-text", "error", recallModel, "od-IN", null],
      ["https://api.sarvam.ai/v2/dictate", "error", dictateModel, "or-IN", '{"preset":"clean"}'],
    ]);
  } finally {
    globalThis.fetch = oldFetch;
    if (previousKey === undefined) delete process.env.SARVAM_API_KEY;
    else process.env.SARVAM_API_KEY = previousKey;
  }
});
