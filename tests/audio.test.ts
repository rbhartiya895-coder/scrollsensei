import assert from "node:assert/strict";
import { test } from "node:test";
import demoMetadata from "../src/config/demo-narration.json";
import { narrationAudioSchema } from "../src/lib/audio/contracts";
import { assembleNarration, InvalidAudioError, readPcm, sampleRate, writeWav } from "../src/lib/audio/wav";
import { planNarration, renderNarration } from "../src/lib/sarvam/bulbul";

function samplePcm(samples = 1_600) {
  const pcm = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i++) pcm.writeInt16LE(i % 2 === 0 ? 1_200 : -1_200, 2 * i);
  return pcm;
}

test("splits narration at sentences and retains segment order and scripts", () => {
  const first = "The reader leaves a note for tomorrow. ".repeat(29).trim();
  const second = "फिर वह अगले पन्ने से पढ़ना शुरू करती है। ".repeat(32).trim();
  const segments = [{ language: "en", text: first }, { language: "hi", text: second }] as const;
  const chunks = planNarration([...segments]);
  assert.ok(chunks.every(({ text }) => text.length <= 1200));
  assert.deepEqual(chunks.map(({ language }) => language), ["en", "hi", "hi"]);
  assert.ok(chunks[1].text.endsWith("।"));
  assert.equal(chunks.filter(({ language }) => language === "hi").map(({ text }) => text).join(" "), second);
  const unbroken = "क".repeat(1400);
  assert.equal(planNarration([{ language: "hi", text: unbroken }]).map(({ text }) => text).join(""), unbroken);
  const longSentence = `Read ${"a page and ".repeat(107)}then stop.`;
  const triple = `Begin with this sentence. ${longSentence} Finish here.`;
  assert.equal(planNarration(Array.from({ length: 6 }, () => ({ language: "en", text: triple }))).length, 18);
});

test("joins validated PCM with exact cue points and rejects malformed WAV", () => {
  const pcm = samplePcm();
  const clip = writeWav([pcm]);
  const { wav, metadata } = assembleNarration([[readPcm(clip), readPcm(clip)], [readPcm(clip)]]);
  assert.deepEqual(readPcm(wav), Buffer.concat([pcm, pcm, pcm]));
  assert.deepEqual(metadata.segmentStarts, [0, 0.2]);
  assert.equal(metadata.duration, 0.3);
  assert.equal(metadata.waveform.length, 96);
  const wrongRate = Buffer.from(clip);
  wrongRate.writeUInt32LE(sampleRate / 2, 24);
  assert.throws(() => readPcm(wrongRate), InvalidAudioError);
  assert.throws(() => readPcm(clip.subarray(0, -2)), InvalidAudioError);
  assert.throws(() => assembleNarration([[Buffer.alloc(200)]]), InvalidAudioError);
  assert.ok(narrationAudioSchema.safeParse(demoMetadata).success);
});

test("uses the official language and voice for each model and permits one explicit 429 retry", async (t) => {
  process.env.SARVAM_API_KEY = "fake-key-for-test";
  const pcm = samplePcm();
  const calls: Array<{ text: string; language_code: string; model: string; speaker: string; speech_sample_rate: number }> = [];
  t.mock.method(globalThis, "fetch", async (url: unknown, init: RequestInit) => {
    assert.equal(String(url), "https://api.sarvam.ai/text-to-speech");
    const body = JSON.parse(String(init.body));
    calls.push(body);
    assert.equal(body.speech_sample_rate, 16000);
    if (calls.length === 1) return Response.json({ message: "try again" }, { status: 429 });
    return Response.json({ audios: [writeWav([pcm]).toString("base64")] });
  });
  const segments = [{ language: "en", text: "Read a page." }, { language: "hi", text: "एक पन्ना पढ़ें।" }] as const;
  const flash = await renderNarration([...segments], "bulbul:v4-flash");
  assert.equal(flash.usage.calls, 3);
  assert.deepEqual(calls.map(({ language_code, speaker }) => [language_code, speaker]),
    [["en-IN", "aparna_en_edtech"], ["hi-IN", "roopa_hi_narration"], ["en-IN", "aparna_en_edtech"]]);
  assert.deepEqual(flash.metadata.segmentStarts, [0, 0.1]);
  await renderNarration([segments[1]], "bulbul:v3");
  assert.equal(calls.at(-1)?.speaker, "roopa");
  assert.equal(calls.at(-1)?.model, "bulbul:v3");
});

test("does not retry invalid output or ambiguous transport failures", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () => Response.json({ audios: ["bad"] }));
  const segment = [{ language: "en", text: "Read a page." }] as const;
  await assert.rejects(renderNarration([...segment], "bulbul:v4-flash"), InvalidAudioError);
  assert.equal(fetchMock.mock.callCount(), 1);
  fetchMock.mock.mockImplementation(async () => { throw new TypeError("network interrupted"); });
  await assert.rejects(renderNarration([...segment], "bulbul:v4-flash"), { code: "unavailable" });
  assert.equal(fetchMock.mock.callCount(), 2);
  await assert.rejects(renderNarration([...segment], "bulbul:v4-flash", AbortSignal.abort()), { code: "timeout" });
  assert.equal(fetchMock.mock.callCount(), 2);
});
