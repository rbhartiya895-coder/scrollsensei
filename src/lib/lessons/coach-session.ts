import type { AsyncAudioInterface, ConversationAgent, InteractionConfig } from "@sarvam/voice-agents-sdk/browser";
import { coachHeader, coachSeconds, type coachContext } from "./coach-contracts";

export type CoachPhase = "connecting" | "listening" | "speaking" | "closing";
export type CoachEnd = "finished" | "time" | "dropped" | "microphone" | "paused" | "busy" | "limit" | "unavailable";
export type CoachSession = { end(): void; setMuted(muted: boolean): void };
export type CoachEvents = {
  onPhase(phase: CoachPhase): void;
  onCaption(role: "user" | "bot", text: string): void;
  onRemaining(seconds: number): void;
  onEnd(reason: CoachEnd): void;
};
export type StartCoach = (lessonId: string, context: ReturnType<typeof coachContext>, events: CoachEvents) => CoachSession;

type Sdk = {
  ConversationAgent: new (options: ConstructorParameters<typeof ConversationAgent>[0]) =>
    Pick<ConversationAgent, "start" | "stop" | "mute" | "unmute">;
  BrowserAudioInterface: new (sampleRate?: number) => AsyncAudioInterface;
};

const sampleRate = 16_000;
const connectMs = 20_000;
/** Longest wait for the last reply after Sarvam ends the call. */
const drainMs = 20_000;
const quietMs = 500;

async function askForMicrophone() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  stream.getTracks().forEach((track) => track.stop());
}

function refusal(error: unknown): CoachEnd {
  // The SDK includes our route's JSON body in its error message.
  const code = error instanceof Error ? /"code":"(paused|busy|limit|unavailable)"/.exec(error.message)?.[1] : undefined;
  return (code as CoachEnd | undefined) ?? "unavailable";
}

/** Runs one live conversation. It ends once, whichever of the reader, the timer or Sarvam comes first. */
export function startCoachSession(lessonId: string, context: Parameters<StartCoach>[1], events: CoachEvents, {
  loadSdk = () => import("@sarvam/voice-agents-sdk/browser") as unknown as Promise<Sdk>,
  microphone = askForMicrophone,
}: { loadSdk?: () => Promise<Sdk>; microphone?: () => Promise<void> } = {}): CoachSession {
  let agent: InstanceType<Sdk["ConversationAgent"]> | undefined;
  let ended = false;
  let live = false;
  let requested = false;
  let closing = false;
  let muted = false;
  let playingUntil = 0;
  let deadline = 0;
  let clock: ReturnType<typeof setInterval> | undefined;
  let drain: ReturnType<typeof setInterval> | undefined;
  let connecting: ReturnType<typeof setTimeout> | undefined;
  const leave = () => end("finished");

  function end(reason: CoachEnd) {
    if (ended) return;
    ended = true;
    clearInterval(clock);
    clearInterval(drain);
    clearTimeout(connecting);
    window.removeEventListener("pagehide", leave);
    void agent?.stop().catch(() => {});
    // A refused request never held a place, so there is nothing to release.
    if (requested) {
      void fetch(`/api/lessons/${lessonId}/coach`, { method: "POST", keepalive: true, cache: "no-store" }).catch(() => {});
    }
    events.onEnd(reason);
  }

  function goLive() {
    if (live || ended) return;
    live = true;
    clearTimeout(connecting);
    deadline = performance.now() + coachSeconds * 1_000;
    events.onRemaining(coachSeconds);
    events.onPhase("listening");
    clock = setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline - performance.now()) / 1_000));
      events.onRemaining(left);
      if (left === 0) end("time");
    }, 250);
  }

  /** Sarvam can end the call before the reader has heard all of the last reply. */
  function finishPlaying(reason: CoachEnd) {
    if (closing || ended) return;
    closing = true;
    agent?.mute();
    events.onPhase("closing");
    const latest = performance.now() + drainMs;
    playingUntil = Math.max(playingUntil, performance.now());
    drain = setInterval(() => {
      const now = performance.now();
      if (now > playingUntil + quietMs || now > latest) end(reason);
    }, 100);
  }

  async function run() {
    try {
      // Asked first, so a refused microphone never spends the reader's daily session.
      await microphone();
    } catch {
      return end("microphone");
    }
    if (ended) return;
    try {
      const { BrowserAudioInterface, ConversationAgent } = await loadSdk();
      if (ended) return;
      const device = new BrowserAudioInterface(sampleRate);
      const audioInterface: AsyncAudioInterface = {
        start: async (capture) => {
          try {
            await device.start(capture);
          } catch {
            return end("microphone");
          }
          // Permission can resolve after the reader has already left.
          if (ended) await device.stop();
        },
        stop: () => device.stop(),
        interrupt: () => {
          playingUntil = 0;
          device.interrupt();
        },
        output: async (audio, rate) => {
          const now = performance.now();
          playingUntil = Math.max(now, playingUntil) + audio.byteLength * 500 / (rate ?? sampleRate);
          await device.output(audio, rate);
        },
      };
      const config = {
        ...context,
        org_id: "app", workspace_id: "app", app_id: "app",
        user_identifier: crypto.randomUUID(), user_identifier_type: "custom",
        interaction_type: "call", input_sample_rate: sampleRate, output_sample_rate: sampleRate,
      } as unknown as InteractionConfig;
      agent = new ConversationAgent({
        apiKey: "", platform: "browser", config, audioInterface,
        baseUrl: `/api/lessons/${lessonId}/coach/`, customHeaders: { [coachHeader]: "1" },
        transcriptCallback: async ({ role, content }) => {
          if (!ended && content?.trim()) events.onCaption(role === "user" ? "user" : "bot", content.trim());
        },
        stateCallback: (state) => {
          if (ended || closing) return;
          if (state === "speaking") events.onPhase("speaking");
          if (state === "listening" && live) events.onPhase("listening");
        },
        // Runs when Sarvam ends the call, and again when we stop it ourselves.
        endCallback: async () => finishPlaying("finished"),
        // The SDK reports a lost connection only here.
        telemetryCallback: ({ name, properties }) => {
          if (name === "ws_connected") goLive();
          if (name === "ws_error") end(live ? "dropped" : "unavailable");
          if (name === "ws_disconnected" && !closing) {
            const { wasClean } = properties as { wasClean?: boolean };
            if (wasClean) finishPlaying("finished");
            else end("dropped");
          }
        },
      });
      requested = true;
      connecting = setTimeout(() => end("unavailable"), connectMs);
      await agent.start();
      if (ended) await agent.stop();
      else if (muted) agent.mute();
    } catch (error) {
      const reason = refusal(error);
      if (reason !== "unavailable") requested = false;
      end(reason);
    }
  }

  window.addEventListener("pagehide", leave);
  events.onPhase("connecting");
  void run();

  return {
    end: () => end("finished"),
    setMuted(next) {
      muted = next;
      if (closing || ended) return;
      if (next) agent?.mute();
      else agent?.unmute();
    },
  };
}
