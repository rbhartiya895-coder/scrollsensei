import "server-only";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { readPcm, sampleRate, writeWav } from "../src/lib/audio/wav";

const runtime = "https://apps.sarvam.ai/api/app-runtime";
const frameBytes = 960; // 30 ms of 16 kHz mono PCM16.
const frameMs = 30;
const maxCallMs = 27_000;
const greetingQuietMs = 900;
const playbackMarginMs = 200;
const maxOutputBytes = sampleRate * 2 * 18;
const settingId = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const frameSchema = z.object({
  type: z.string(),
  event_id: z.string().max(256).optional(),
  role: z.enum(["user", "bot"]).optional(),
  content: z.string().trim().min(1).max(2500).optional(),
  audio_base64: z.string().max(128 * 1024).optional(),
  sample_rate: z.number().optional(),
  status: z.enum(["pending", "completed", "failed"]).optional(),
});

class RuntimeStatusError extends Error {
  constructor(readonly status: number) { super("Voice Agents runtime returned HTTP " + status + "."); }
}

export function validateCoachAudio(wav: Buffer) {
  const pcm = readPcm(wav);
  if (pcm.length < sampleRate || pcm.length > sampleRate * 2 * 8 || !pcm.some((sample) => sample !== 0)) {
    throw new Error("Record between half a second and eight seconds of audible speech.");
  }
  return pcm;
}

async function resolveSocket(signal?: AbortSignal) {
  const { SAMVAAD_API_KEY, SAMVAAD_ORG_ID, SAMVAAD_WORKSPACE_ID, SAMVAAD_APP_ID } = process.env;
  const ids = z.tuple([settingId, settingId, settingId]).safeParse([SAMVAAD_ORG_ID, SAMVAAD_WORKSPACE_ID, SAMVAAD_APP_ID]);
  if (!ids.success || !SAMVAAD_API_KEY?.trim()) throw new Error("Voice Agents is not configured.");
  const [org, workspace, app] = ids.data;
  const response = await fetch(runtime + "/orgs/" + org + "/workspaces/" + workspace + "/apps/" + app + "/url?interaction_type=call", {
    headers: { "X-API-Key": SAMVAAD_API_KEY.trim() },
    cache: "no-store", redirect: "error",
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(6_000)]) : AbortSignal.timeout(6_000),
  });
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw new RuntimeStatusError(response.status);
  }
  const data = z.object({ url: z.url().max(8192), reference_id: z.string().min(1) }).parse(await response.json());
  const url = new URL(data.url);
  if (url.protocol !== "wss:" || !url.hostname.endsWith(".sarvam.ai") || url.port || url.username || url.password || url.hash) {
    throw new Error("Voice Agents returned an unexpected connection URL.");
  }
  const params = new URLSearchParams({
    user_identifier: randomUUID(), user_identifier_type: "custom",
    input_sample_rate: String(sampleRate), output_sample_rate: String(sampleRate), interaction_type: "call",
  });
  // Preserve the signed query as issued by the provider.
  return url.href + (url.search ? "&" : "?") + params;
}

export async function requestVoiceCoach(wav: Buffer, signal?: AbortSignal) {
  const pcm = validateCoachAudio(wav);
  let url: string;
  try {
    url = await resolveSocket(signal);
  } catch (error) {
    const status = error instanceof RuntimeStatusError ? " (HTTP " + error.status + ")" : "";
    throw new Error("Voice Agents could not authorize a connection" + status + ".");
  }
  signal?.throwIfAborted();

  return new Promise<{ heard: string; reply: string; wav: Buffer }>((resolve, reject) => {
    const socket = new WebSocket(url);
    let sendStart: ReturnType<typeof setTimeout> | undefined;
    let greetingPlaybackEnd = 0;
    let greetingFrames = 0;
    let greetingCompleted = false;
    let microphone: ReturnType<typeof setInterval> | undefined;
    let speaking = false;
    const eventCounts: Record<string, number> = {};
    let responseIdle: ReturnType<typeof setTimeout> | undefined;
    let heard = "";
    let reply = "";
    let sent = 0;
    let outputSize = 0;
    let finished = false;
    const chunks: Buffer[] = [];
    const silence = Buffer.alloc(frameBytes);
    const deadline = setTimeout(finish, maxCallMs);
    signal?.addEventListener("abort", finish, { once: true });

    function send(type: string, fields: Record<string, unknown> = {}) {
      if (socket.readyState !== WebSocket.OPEN) return;
      socket.send(JSON.stringify({ type, origin: "client", timestamp: Date.now() / 1000, ...fields }));
    }

    function finish() {
      if (finished) return;
      finished = true;
      clearTimeout(deadline);
      clearTimeout(sendStart);
      clearInterval(microphone);
      clearTimeout(responseIdle);
      signal?.removeEventListener("abort", finish);
      if (socket.readyState === WebSocket.OPEN) send("client.action.interaction_end");
      if (socket.readyState < WebSocket.CLOSING) socket.close();
      if (!signal?.aborted && heard && reply && outputSize >= sampleRate / 2 && chunks.some((part) => part.some((byte) => byte !== 0))) {
        resolve({ heard, reply, wav: writeWav(chunks) });
      } else {
        reject(new Error("Voice Agents did not return a complete spoken response (sent " + sent + " PCM bytes, received " + outputSize + " reply PCM bytes, heard=" + Boolean(heard) + ", reply=" + Boolean(reply) + ", greeting frames=" + greetingFrames + ", greeting completed=" + greetingCompleted + ", events=" + JSON.stringify(eventCounts) + ")."));
      }
    }

    function beginInput() {
      clearTimeout(sendStart);
      speaking = true;
    }

    // The SDK streams the microphone from connection until the call ends, so silence
    // surrounds the clip here too. Turn detection needs that continuous signal.
    function openMicrophone() {
      const started = performance.now();
      let frames = 0;
      microphone = setInterval(() => {
        const due = Math.floor((performance.now() - started) / frameMs);
        while (frames < due) {
          frames++;
          let frame: Buffer = silence;
          if (speaking && sent < pcm.length) {
            const clip = pcm.subarray(sent, sent + frameBytes);
            sent += clip.length;
            frame = clip.length === frameBytes ? clip : Buffer.concat([clip, silence]).subarray(0, frameBytes);
          }
          send("client.media.audio_chunk", {
            audio_base64: frame.toString("base64"), format: "audio/wav", sample_rate: sampleRate,
          });
        }
      }, frameMs);
    }

    socket.addEventListener("open", () => {
      send("client.action.interaction_start");
      openMicrophone();
      // A server that starts by listening does not send greeting audio.
      sendStart = setTimeout(beginInput, 4500);
    });
    socket.addEventListener("message", ({ data }) => {
      if (finished || typeof data !== "string" || data.length > 160 * 1024) return;
      let raw: unknown;
      try { raw = JSON.parse(data); } catch { return; }
      const parsed = frameSchema.safeParse(raw);
      if (!parsed.success) return;
      const event = parsed.data;
      // Event names only: never content, audio or identifiers.
      const name = /^server\.[a-z_.]{1,60}$/.test(event.type) ? event.type.slice(7) : "other";
      eventCounts[name] = (eventCounts[name] ?? 0) + 1;
      if (event.type === "server.system.ping") send("client.system.pong", { event_id: event.event_id });
      if (event.type === "server.action.interaction_end") return finish();
      const audio = event.type === "server.media.audio_chunk" || event.type === "server.media.audio";
      const transcript = event.type === "server.event.transcription";
      if (audio && !speaking && event.status !== "failed") {
        const pcmFrame = Buffer.from(event.audio_base64 ?? "", "base64");
        const now = performance.now();
        const rate = event.sample_rate && event.sample_rate > 0 ? event.sample_rate : sampleRate;
        let energy = 0;
        const samples = Math.floor(pcmFrame.length / 2);
        for (let sample = 0; sample < samples; sample++) energy += pcmFrame.readInt16LE(sample * 2) ** 2;
        const audible = samples > 0 && Math.sqrt(energy / samples) > 32768 * 0.01;
        if (audible) {
          greetingFrames++;
          greetingPlaybackEnd = Math.max(now, greetingPlaybackEnd) + samples * 1000 / rate;
        }
        if (event.status === "completed" || audible) {
          clearTimeout(sendStart);
          greetingCompleted = event.status === "completed";
          // Zero-energy keepalives must not cancel an input slot when the runtime omits completion.
          const margin = greetingCompleted ? playbackMarginMs : greetingQuietMs;
          sendStart = setTimeout(beginInput, Math.max(0, greetingPlaybackEnd - now) + margin);
        }
      }

      if (transcript && event.role === "user" && sent > 0 && event.content) heard = event.content;
      if (transcript && event.role === "bot" && heard && event.content) {
        reply = [reply, event.content].filter(Boolean).join(" ").slice(0, 2500);
      }
      if (audio && heard && event.audio_base64 && (event.sample_rate === undefined || event.sample_rate === sampleRate)) {
        const chunk = Buffer.from(event.audio_base64, "base64");
        if (chunk.length % 2 || chunk.length + outputSize > maxOutputBytes) return finish();
        chunks.push(chunk);
        outputSize += chunk.length;
      }
      if ((audio || transcript) && heard && reply && outputSize) {
        clearTimeout(responseIdle);
        responseIdle = setTimeout(finish, 1300);
      }
    });
    socket.addEventListener("error", finish);
    socket.addEventListener("close", finish);
  });
}
