import "server-only";

import { z } from "zod";
import { maxAudioBytes, readPcm, sampleRate } from "../audio/wav";

const origin = "https://api.sarvam.ai";
// Observed in an authenticated create response. No Sarvam page naming it was found.
const studioBucket = "saas-prod-studio-app.s3.amazonaws.com";
const statusSchema = z.enum(["not_started", "queued", "in_progress", "completed", "partial_failure", "failed", "deleted"]);
export const dubJobId = z.string().regex(/^[a-zA-Z0-9_-]{1,96}$/);
const jobSchema = z.object({ job_id: dubJobId, upload_url: z.url(), voice_cloning: z.literal(false).optional() });
const exportSchema = z.object({
  target_language: z.string(), export_type: z.string(), status: z.string(),
  is_stale: z.boolean().optional(), download_url: z.url().nullish(),
});

export function validateWalkthroughSource(source: Buffer) {
  const pcm = readPcm(source);
  const seconds = pcm.length / (2 * sampleRate);
  if (seconds < 1 || seconds > 20) throw new Error("Provide at most 20 seconds of original spoken audio.");
  if (!pcm.some((sample) => sample !== 0)) throw new Error("The source WAV is silent.");
}

async function request(url: string | URL, init: RequestInit) {
  let response;
  try {
    response = await fetch(url, { ...init, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new Error("Dubbing request could not be confirmed. Check the existing job before proceeding.");
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw new Error("Dubbing request failed (HTTP " + response.status + ").");
  }
  return response;
}

async function readBounded(response: Response, limit: number) {
  if (!response.body) throw new Error("Dubbing returned an empty result.");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, length);
      length += value.byteLength;
      if (length > limit) throw new Error("Dubbing response exceeded its size limit.");
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

async function control<T>(path: string, schema: z.ZodType<T>, options: { method?: "POST"; body?: string } = {}) {
  const key = process.env.SARVAM_API_KEY?.trim();
  if (!key) throw new Error("Set the authorized development SARVAM_API_KEY.");
  const response = await request(origin + "/dubbing/jobs" + path, {
    ...options,
    headers: { "api-subscription-key": key, ...(options.body && { "content-type": "application/json" }) },
  });
  try {
    const parsed = z.object({ status: z.literal("success"), data: schema });
    return parsed.parse(JSON.parse((await readBounded(response, 128 * 1024)).toString("utf8"))).data;
  } catch {
    throw new Error("Dubbing returned an invalid status or response.");
  }
}

function signedUrl(value: string, path: string, operation: "upload" | "download") {
  const url = new URL(value);
  const proxy = url.origin === origin && url.pathname === path && url.search;
  // Sarvam assigns the Azure account and blob path in its authenticated control response.
  const params = url.searchParams;
  const permissions = params.get("sp") ?? "";
  const azureBlob = /^[a-z0-9]{3,24}\.blob\.core\.windows\.net$/.test(url.hostname) &&
    /^\/[^/]+\/.+/.test(url.pathname) && params.getAll("sig").length === 1 &&
    params.get("sig") && params.get("sv") && params.get("se") && params.get("sr") === "b" &&
    (operation === "upload" ? /^[cw]+$/.test(permissions) : permissions === "r");
  const one = (name: string) => params.getAll(name).length === 1 && Boolean(params.get(name));
  const s3Object = url.hostname === studioBucket && /^\/[^/]+\/.+/.test(url.pathname) &&
    params.get("X-Amz-Algorithm") === "AWS4-HMAC-SHA256" &&
    ["X-Amz-Algorithm", "X-Amz-Credential", "X-Amz-Date", "X-Amz-Expires", "X-Amz-SignedHeaders", "X-Amz-Signature"].every(one);
  if (url.protocol !== "https:" || url.port || url.username || url.password || url.hash || (!proxy && !azureBlob && !s3Object)) {
    throw new Error("Dubbing returned an unexpected transfer URL (host " + url.hostname + ").");
  }
  return url;
}

/** Says where a signed URL points without revealing its signature, blob path or any other value. */
export function describeTransferUrl(value: string) {
  const url = new URL(value);
  const params = url.searchParams;
  return JSON.stringify({
    protocol: url.protocol, hostname: url.hostname, port: url.port || "default",
    pathSegments: url.pathname.split("/").filter(Boolean).length,
    parameterNames: [...new Set(params.keys())].sort(),
    permissions: /^[a-z]{1,12}$/.test(params.get("sp") ?? "") ? params.get("sp") : null,
    resource: /^[a-z]{1,3}$/.test(params.get("sr") ?? "") ? params.get("sr") : null,
  });
}

type SavedJob = { jobId: string; uploadUrl: string };

/** Creates the job record only. Nothing is uploaded or processed here. */
export async function createWalkthroughDub(source: Buffer, rememberJob: (job: SavedJob) => Promise<void>) {
  validateWalkthroughSource(source);
  const job = await control("", jobSchema, {
    method: "POST",
    body: JSON.stringify({
      src_lang: "en-IN", target_langs: ["hi-IN"], export_options: ["audio", "srt"],
      num_speakers: 1, voice_cloning: false, voice_id: "ishita", editor_flow: false,
      job_name: "ScrollSensei reading walkthrough",
    }),
  });
  const saved = { jobId: job.job_id, uploadUrl: job.upload_url };
  await rememberJob(saved);
  return saved;
}

/** Uploads to an existing job and starts it. `reserveStart` must throw if a start was already attempted. */
export async function processWalkthroughDub(source: Buffer, saved: SavedJob, reserveStart: () => Promise<void>) {
  validateWalkthroughSource(source);
  const jobId = dubJobId.parse(saved.jobId);
  const upload = await request(signedUrl(saved.uploadUrl, "/dubbing/uploads/" + jobId, "upload"), {
    method: "PUT", headers: { "content-type": "audio/wav", "x-ms-blob-type": "BlockBlob" },
    body: Uint8Array.from(source),
  });
  await upload.body?.cancel().catch(() => {});
  await reserveStart();
  const start = await request(origin + "/dubbing/jobs/" + jobId + "/start", {
    method: "POST", headers: { "api-subscription-key": process.env.SARVAM_API_KEY?.trim() ?? "" },
  });
  await start.body?.cancel().catch(() => {});
}

function convertSrt(source: Buffer) {
  const text = new TextDecoder("utf-8", { fatal: true }).decode(source).replace(/\r\n?/g, "\n").trim();
  const cues = text.split(/\n{2,}/).map((block) => {
    const [index, timing, ...lines] = block.split("\n");
    const pattern = /^\d{2}:[0-5]\d:[0-5]\d,\d{3} --> \d{2}:[0-5]\d:[0-5]\d,\d{3}$/;
    if (!/^\d+$/.test(index) || !pattern.test(timing ?? "") || !lines.join("").trim()) {
      throw new Error("Dubbing returned invalid subtitles.");
    }
    const [from, to] = timing.split(" --> ");
    if (to <= from) throw new Error("Dubbing returned invalid subtitle timing.");
    const escaped = lines.join("\n").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    return timing.replaceAll(",", ".") + "\n" + escaped;
  });
  return "WEBVTT\n\n" + cues.join("\n\n") + "\n";
}

export async function collectWalkthroughDub(jobId: string) {
  const path = "/" + dubJobId.parse(jobId);
  const { status } = await control(path + "/live-status", z.object({ status: statusSchema }));
  if (status === "failed" || status === "deleted") throw new Error("The dubbing job did not complete.");
  if (status !== "completed" && status !== "partial_failure") return null;

  const { exports } = await control(path + "/export-status?limit=10", z.object({ exports: z.array(exportSchema).max(10) }));
  const desired = exports.filter((item) => item.target_language === "hi-IN" && !item.is_stale);
  const audio = desired.find((item) => item.export_type === "audio");
  const subtitles = desired.find((item) => item.export_type === "srt");
  if (audio?.status === "failed" || subtitles?.status === "failed") throw new Error("A required dubbing export failed.");
  if (audio?.status !== "completed" || !audio.download_url || subtitles?.status !== "completed" || !subtitles.download_url) return null;

  const downloadPath = "/dubbing/exports/" + jobId + "/hi-IN/";
  const audioUrl = signedUrl(audio.download_url, downloadPath + "audio", "download");
  const subtitleUrl = signedUrl(subtitles.download_url, downloadPath + "srt", "download");
  const [wav, srt] = await Promise.all([
    request(audioUrl, {}).then((r) => readBounded(r, maxAudioBytes)),
    request(subtitleUrl, {}).then((r) => readBounded(r, 32 * 1024)),
  ]);
  if (wav.length < 44 || wav.toString("ascii", 0, 4) !== "RIFF" || wav.toString("ascii", 8, 12) !== "WAVE" ||
    wav.readUInt32LE(4) + 8 !== wav.length) throw new Error("Dubbing returned invalid WAV audio.");
  return { wav, vtt: convertSrt(srt) };
}
