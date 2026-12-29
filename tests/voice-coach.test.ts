import assert from "node:assert/strict";
import { test } from "node:test";
import { writeWav, readPcm } from "../src/lib/audio/wav";
import { requestVoiceCoach } from "../scripts/voice-coach-probe";

for (const completion of [true, false]) {
  test(completion ? "starts input after greeting completion" : "starts input after audible greeting and quiet when completion is missing", async (t) => {
    for (const key of ["SAMVAAD_API_KEY", "SAMVAAD_ORG_ID", "SAMVAAD_WORKSPACE_ID", "SAMVAAD_APP_ID"]) {
      const previous = process.env[key];
      process.env[key] = "fixture";
      t.after(() => {
        if (previous === undefined) delete process.env[key];
        else process.env[key] = previous;
      });
    }
    let transfers = 0;
    let quietInput = 0;
    let quietAfterClip = 0;
    let connections = 0;
    let greetingCompleted = false;
    const greeting = Buffer.alloc(960, 8).toString("base64");
    const silence = Buffer.alloc(960).toString("base64");
    let greetingAt = 0;
    let quietFrames = 0;
    let silenceTimer: ReturnType<typeof setInterval> | undefined;
    t.after(() => clearInterval(silenceTimer));
    const answer = Buffer.alloc(16000, 2).toString("base64");
    const original = globalThis.WebSocket;
    class FixtureSocket extends EventTarget {
      static OPEN = 1;
      static CLOSING = 2;
      readyState = FixtureSocket.OPEN;
      constructor(url: string) {
        super();
        connections++;
        assert.equal(new URL(url).hostname, "runtime.sarvam.ai");
        queueMicrotask(() => this.dispatchEvent(new Event("open")));
      }
      send(message: string) {
        const frame = JSON.parse(message);
        if (frame.type === "client.action.interaction_start") {
          queueMicrotask(() => {
            greetingAt = performance.now();
            this.receive({ type: "server.media.audio_chunk", audio_base64: greeting, status: "pending" });
          });
          if (completion) {
            setTimeout(() => {
              greetingCompleted = true;
              this.receive({ type: "server.media.audio_chunk", status: "completed", audio_base64: "" });
            }, 500);
          } else {
            silenceTimer = setInterval(() => {
              quietFrames++;
              this.receive({ type: "server.media.audio_chunk", audio_base64: silence, status: "pending" });
            }, 80);
          }
        }
        if (frame.type !== "client.media.audio_chunk") return;
        assert.equal(frame.format, "audio/wav");
        assert.equal(frame.sample_rate, 16000);
        const pcm = Buffer.from(frame.audio_base64, "base64");
        assert.equal(pcm.length, 960);
        if (pcm.every((byte) => byte === 0)) {
          // An open microphone keeps streaming before and after speech.
          if (transfers) quietAfterClip++;
          else quietInput++;
          return;
        }
        if (++transfers === 1) {
          assert(quietInput > 5, "silence streams while the greeting plays");
          assert.equal(greetingCompleted, completion);
          if (!completion) {
            assert(quietFrames > 1);
            assert(performance.now() - greetingAt >= 850);
          }
          setTimeout(() => {
            this.receive({ type: "server.event.transcription", role: "user", content: "Photosynthesis" });
            this.receive({ type: "server.media.audio_chunk", audio_base64: answer });
            this.receive({ type: "server.event.transcription", role: "bot", content: "Explain it from memory." });
            this.receive({ type: "server.action.interaction_end" });
          }, 700);
        }
      }
      close() { this.readyState = 3; }
      receive(frame: object) {
        this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(frame) }));
      }
    }
    globalThis.WebSocket = FixtureSocket as unknown as typeof WebSocket;
    t.after(() => { globalThis.WebSocket = original; });
    const lookup = t.mock.method(globalThis, "fetch", async () => Response.json({
      url: "wss://runtime.sarvam.ai/socket?credential=fixture", reference_id: "fixture",
    }));
    await assert.rejects(requestVoiceCoach(writeWav([Buffer.alloc(16000)])), /audible speech/);
    assert.equal(lookup.mock.callCount(), 0);
    const result = await requestVoiceCoach(writeWav([Buffer.alloc(16000, 1)]));
    assert.equal(result.heard, "Photosynthesis");
    assert.equal(result.reply, "Explain it from memory.");
    assert.deepEqual(readPcm(result.wav), Buffer.from(answer, "base64"));
    assert.equal(connections, 1);
    assert(quietAfterClip > 3, "silence keeps streaming after the clip");
  });
}
