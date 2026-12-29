import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import localizedAudio from "../src/config/demo-localized-audio.json";
import { narrationAudioSchema } from "../src/lib/audio/contracts";
import { readPcm, sampleRate, writeWav } from "../src/lib/audio/wav";
import { demoLesson, gradeDemoQuestion, localizedDemoLessons } from "../src/lib/lessons/demo";
import { hasLessonScript, lessonLanguageCodes } from "../src/lib/lessons/languages";
import { cachedTranslation, translateLesson, translationKey } from "../src/lib/lessons/translation";
import { readVoiceRecording } from "../src/lib/lessons/voice-server";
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

test("translation validates native narration and preserves option positions under concurrent provider calls", async () => {
  let active = 0;
  let peak = 0;
  const view = await translateLesson(demoLesson, "ta", async (text) => {
    active++;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setImmediate(resolve));
    active--;
    return `தமிழ் ${text}`;
  });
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

test("an English translation only pays for the Hindi parts and refuses text that stayed Hindi", async () => {
  const sent: string[] = [];
  const view = await translateLesson(demoLesson, "en", async (text) => { sent.push(text); return `Now in English, part ${sent.length}.`; });
  const hindi = demoLesson.narration.filter(({ language }) => language === "hi");
  assert.ok(hindi.length > 0);
  assert.deepEqual(sent.filter((text) => !/[\u0900-\u097f]/.test(text)), []);
  assert.ok(sent.length >= hindi.length);
  assert.ok(view.narration.every(({ language, text }) => language === "en" && !/[\u0900-\u097f]/.test(text)));
  await assert.rejects(translateLesson(demoLesson, "en", async (text) => text), { code: "invalid_response" });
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
