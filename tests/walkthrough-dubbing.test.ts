import assert from "node:assert/strict";
import { test } from "node:test";
import { writeWav } from "../src/lib/audio/wav";
import { collectWalkthroughDub, createWalkthroughDub, describeTransferUrl, processWalkthroughDub } from "../src/lib/sarvam/walkthrough-dubbing";

const id = "dub_fixture";
const base = "https://dubfixture.blob.core.windows.net";
const sas = "?sv=2024-01-01&se=2030-01-01&sr=b&sig=fixture&sp=";
const wav = writeWav([Buffer.alloc(32_000, 1)]);
// Studio exports are 44.1 kHz stereo 24-bit, so a 20-second dub is larger than a source clip.
const dubbedWav = writeWav([Buffer.alloc(5_300_000, 1)]);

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
      return new Response(path.endsWith("/audio") ? Uint8Array.from(dubbedWav) : "1\r\n00:00:00,000 --> 00:00:01,000\r\nपढ़ें <अब> & सोचें\r\n");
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

  await assert.rejects(createWalkthroughDub(writeWav([Buffer.alloc(640_002, 1)]), async () => assert.fail("Unexpected receipt")));
  assert.equal(mockFetch.mock.callCount(), 0);
  const refused = await createWalkthroughDub(wav, async (job) => { assert.equal(job.jobId, id); });
  await assert.rejects(processWalkthroughDub(wav, refused, async () => assert.fail("Unexpected start")), /unexpected transfer URL/);
  assert.deepEqual(sequence, ["/dubbing/jobs"]);
  sequence.length = 0;
  uploadPermissions = "cw";
  const saved = await createWalkthroughDub(wav, async () => { sequence.push("receipt"); });
  await processWalkthroughDub(wav, saved, async () => { sequence.push("reserved"); });
  assert.deepEqual(sequence, ["/dubbing/jobs", "receipt", "/dubs/source.mp4", "reserved", "/dubbing/jobs/" + id + "/start"]);
  sequence.length = 0;
  await assert.rejects(processWalkthroughDub(wav, saved, async () => { throw new Error("already started"); }), /already started/);
  assert.equal(sequence.some((path) => path.endsWith("/start")), false);
  assert.equal(await collectWalkthroughDub(id), null);
  ready = true;
  wrongOrigin = true;
  await assert.rejects(collectWalkthroughDub(id), /unexpected transfer URL/);
  assert.equal(sequence.some((path) => path.includes("/exports/")), false);
  wrongOrigin = false;
  const output = await collectWalkthroughDub(id);
  assert.equal(output?.wav.equals(dubbedWav), true);
  assert.equal(output?.vtt, "WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nपढ़ें &lt;अब&gt; &amp; सोचें\n");
});

test("describes a transfer URL without its signature, path or parameter values", () => {
  const text = describeTransferUrl("https://dubfixture.blob.core.windows.net/private-container/private-name.wav?sig=SECRETSIG&sp=cw&sr=b&se=2030-01-01");
  assert.deepEqual(JSON.parse(text), {
    protocol: "https:", hostname: "dubfixture.blob.core.windows.net", port: "default", pathSegments: 2,
    parameterNames: ["se", "sig", "sp", "sr"], permissions: "cw", resource: "b",
  });
  assert.doesNotMatch(text, /SECRETSIG|private|2030/);
});

test("uploads to the exact Studio bucket only, and refuses lookalikes before any request", async (t) => {
  const key = process.env.SARVAM_API_KEY;
  process.env.SARVAM_API_KEY = "dev-fixture";
  t.after(() => {
    if (key === undefined) delete process.env.SARVAM_API_KEY;
    else process.env.SARVAM_API_KEY = key;
  });
  const requests: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string | URL, init: RequestInit) => {
    const { hostname } = new URL(url);
    requests.push(hostname);
    assert.equal(new Headers(init.headers).has("api-subscription-key"), hostname === "api.sarvam.ai");
    return new Response(null, { status: 200 });
  });
  const bucket = "saas-prod-studio-app.s3.amazonaws.com";
  const unsigned = "?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=fixture&X-Amz-Date=20300101T000000Z&X-Amz-Expires=3600&X-Amz-SignedHeaders=host";
  const signed = unsigned + "&X-Amz-Signature=fixture";
  const refused = [
    "https://another-bucket.s3.amazonaws.com/jobs/source.wav" + signed,
    "https://s3.amazonaws.com/saas-prod-studio-app/jobs/source.wav" + signed,
    "https://" + bucket + ".invalid.example/jobs/source.wav" + signed,
    "http://" + bucket + "/jobs/source.wav" + signed,
    "https://" + bucket + "/jobs/source.wav" + unsigned,
    "https://" + bucket + "/jobs/source.wav" + unsigned + "&X-Amz-Signature=",
  ];
  for (const uploadUrl of refused) {
    await assert.rejects(processWalkthroughDub(wav, { jobId: id, uploadUrl }, async () => assert.fail("Unexpected start")), /unexpected transfer URL/);
  }
  assert.deepEqual(requests, []);
  await processWalkthroughDub(wav, { jobId: id, uploadUrl: "https://" + bucket + "/jobs/source.wav" + signed }, async () => {});
  assert.deepEqual(requests, [bucket, "api.sarvam.ai"]);
});
