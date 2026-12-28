import assert from "node:assert/strict";
import { test } from "node:test";
import { writeWav } from "../src/lib/audio/wav";
import { collectWalkthroughDub, submitWalkthroughDub } from "../src/lib/sarvam/walkthrough-dubbing";

const id = "dub_fixture";
const base = "https://dubfixture.blob.core.windows.net";
const sas = "?sv=2024-01-01&se=2030-01-01&sr=b&sig=fixture&sp=";
const wav = writeWav([Buffer.alloc(32_000, 1)]);

test("validates the source, submits one paid job, and separates signed transfers from API credentials", async (t) => {
  const key = process.env.SARVAM_API_KEY;
  process.env.SARVAM_API_KEY = "dev-fixture";
  t.after(() => {
    if (key === undefined) delete process.env.SARVAM_API_KEY;
    else process.env.SARVAM_API_KEY = key;
  });
  const sequence: string[] = [];
  let ready = false;
  let uploadPermissions = "rwd";
  let wrongOrigin = false;
  const mockFetch = t.mock.method(globalThis, "fetch", async (url: string | URL, init: RequestInit) => {
    const path = new URL(url).pathname;
    sequence.push(path);
    assert.equal(init.redirect, "error");
    const headers = new Headers(init.headers);
    if (path === "/dubs/source.mp4") {
      assert.equal(headers.has("api-subscription-key"), false);
      assert.equal(headers.get("x-ms-blob-type"), "BlockBlob");
      return new Response(null, { status: 201 });
    }
    if (path.includes("/exports/")) {
      assert.equal(headers.has("api-subscription-key"), false);
      return new Response(path.endsWith("/audio") ? Uint8Array.from(wav) : "1\r\n00:00:00,000 --> 00:00:01,000\r\nपढ़ें <अब> & सोचें\r\n");
    }
    assert.equal(headers.get("api-subscription-key"), "dev-fixture");
    if (path.endsWith("/start")) return Response.json({ status: "success", data: { project_id: id } });

    if (path === "/dubbing/jobs") {
      assert.deepEqual(JSON.parse(String(init.body)), {
        src_lang: "en-IN", target_langs: ["hi-IN"], export_options: ["audio", "srt"],
        num_speakers: 1, voice_cloning: false, voice_id: "ishita", editor_flow: false,
        job_name: "ScrollSensei reading walkthrough",
      });
      return Response.json({ status: "success", data: {
        job_id: id, upload_url: base + "/dubs/source.mp4" + sas + uploadPermissions, voice_cloning: false,
      } });
    }
    const data = path.endsWith("/live-status") ? { status: "completed" } : {
      exports: ["audio", "srt"].map((type) => ({
        target_language: "hi-IN", export_type: type,
        status: ready || type === "audio" ? "completed" : "queued", is_stale: false,
        download_url: (wrongOrigin ? "https://invalid.example" : base) + "/dubbing/exports/" + id + "/hi-IN/" + type + sas + "r",
      })),
    };
    return Response.json({ status: "success", data });
  });

  await assert.rejects(submitWalkthroughDub(writeWav([Buffer.alloc(640_002, 1)]), async () => assert.fail("Unexpected receipt")));
  assert.equal(mockFetch.mock.callCount(), 0);
  await assert.rejects(submitWalkthroughDub(wav, async () => {}), /unexpected transfer URL/);
  assert.deepEqual(sequence, ["/dubbing/jobs"]);
  sequence.length = 0;
  uploadPermissions = "cw";
  await submitWalkthroughDub(wav, async (jobId) => {
    assert.equal(jobId, id);
    sequence.push("receipt");
  });
  assert.deepEqual(sequence, ["/dubbing/jobs", "receipt", "/dubs/source.mp4", "/dubbing/jobs/" + id + "/start"]);
  assert.equal(await collectWalkthroughDub(id), null);
  ready = true;
  wrongOrigin = true;
  await assert.rejects(collectWalkthroughDub(id), /unexpected transfer URL/);
  assert.equal(sequence.some((path) => path.includes("/exports/")), false);
  wrongOrigin = false;
  const output = await collectWalkthroughDub(id);
  assert.deepEqual(output?.wav, wav);
  assert.equal(output?.vtt, "WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nपढ़ें &lt;अब&gt; &amp; सोचें\n");
});
