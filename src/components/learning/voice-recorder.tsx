"use client";

import { Mic, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { voiceSampleRate, voiceSeconds } from "@/lib/lessons/voice-contracts";

function pcmHeader(samples: number) {
  const bytes = new ArrayBuffer(44 + samples * 2);
  const data = new DataView(bytes);
  for (const [offset, tag] of [[0, "RIFF"], [8, "WAVEfmt "], [36, "data"]] as const) {
    for (let index = 0; index < tag.length; index++) data.setUint8(offset + index, tag.charCodeAt(index));
  }
  data.setUint32(4, bytes.byteLength - 8, true);
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 1, true);
  data.setUint32(24, voiceSampleRate, true);
  data.setUint32(28, voiceSampleRate * 2, true);
  data.setUint16(32, 2, true);
  data.setUint16(34, 16, true);
  data.setUint32(40, samples * 2, true);
  return { bytes, data };
}

async function toWav(data: Blob) {
  const context = new OfflineAudioContext(1, 1, voiceSampleRate);
  const decoded = await context.decodeAudioData(await data.arrayBuffer());
  const length = Math.min(decoded.length, voiceSeconds * voiceSampleRate);
  if (length < voiceSampleRate / 2) throw new Error("Record at least half a second before stopping.");
  const wav = pcmHeader(length);
  const channels = Array.from({ length: decoded.numberOfChannels }, (_, index) => decoded.getChannelData(index));
  for (let index = 0; index < length; index++) {
    const mean = channels.reduce((sum, channel) => sum + channel[index], 0) / channels.length;
    wav.data.setInt16(44 + index * 2, Math.round(Math.max(-1, Math.min(1, mean)) * 32767), true);
  }
  return new Blob([wav.bytes], { type: "audio/wav" });
}

type Capture = {
  recorder: MediaRecorder;
  timer: ReturnType<typeof setInterval>;
  deadline: ReturnType<typeof setTimeout>;
};

function release(capture: Capture) {
  clearInterval(capture.timer);
  clearTimeout(capture.deadline);
  capture.recorder.stream.getTracks().forEach((track) => track.stop());
}

function permissionMessage(error: unknown) {
  if (!(error instanceof DOMException)) return "Could not start the microphone. Try again.";
  if (error.name === "NotAllowedError" || error.name === "SecurityError") {
    return "Microphone access was denied. Allow it in your browser settings to record.";
  }
  if (error.name === "NotFoundError") return "No microphone was found on this device.";
  return "Could not use your microphone. Check whether another app is using it.";
}

export function VoiceRecorder({ label, onRecording, disabled }: {
  label: string; onRecording: (blob: Blob | null) => void; disabled: boolean;
}) {
  const [phase, setPhase] = useState<"ready" | "permission" | "recording" | "preparing">("ready");
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState("");
  const active = useRef<Capture | null>(null);
  const attempt = useRef(0);

  useEffect(() => () => {
    attempt.current++;
    if (active.current) {
      const capture = active.current;
      active.current = null;
      if (capture.recorder.state !== "inactive") capture.recorder.stop();
      release(capture);
    }
  }, []);

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined" || typeof OfflineAudioContext === "undefined") {
      setError("Recording needs a supported browser on an HTTPS page.");
      return;
    }

    const request = ++attempt.current;
    setPhase("permission");
    setError("");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (request !== attempt.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const mimeType = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"]
        .find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      const started = performance.now();
      recorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
      recorder.onerror = () => {
        const capture = active.current;
        if (capture?.recorder !== recorder) return;
        active.current = null;
        release(capture);
        setPhase("ready");
        setError("Recording stopped unexpectedly. Try again.");
      };
      recorder.onstop = async () => {
        const capture = active.current;
        if (capture?.recorder !== recorder) return;
        active.current = null;
        release(capture);
        setPhase("preparing");
        try {
          const wav = await toWav(new Blob(chunks, { type: recorder.mimeType }));
          if (request === attempt.current) onRecording(wav);
        } catch (error) {
          if (request === attempt.current) setError(error instanceof Error && error.name === "Error" ? error.message :
            "This recording could not be decoded. Try recording again.");
        } finally {
          if (request === attempt.current) setPhase("ready");
        }
      };
      recorder.start();
      onRecording(null);
      setElapsed(0);
      active.current = {
        recorder,
        timer: setInterval(() => setElapsed(Math.min(voiceSeconds, Math.floor((performance.now() - started) / 1_000))), 250),
        deadline: setTimeout(() => stop(), voiceSeconds * 1_000),
      };
      setPhase("recording");
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      if (request === attempt.current) {
        setError(permissionMessage(error));
        setPhase("ready");
      }
    }
  }

  function stop() {
    const capture = active.current;
    if (capture && capture.recorder.state !== "inactive") capture.recorder.stop();
  }

  return <div className="voice-capture" data-recording={phase === "recording"}>
    <div className="voice-controls">
      {phase === "recording" ? <Button type="button" variant="quiet" onClick={stop}><Square size={16} aria-hidden="true" /> Stop recording</Button> :
        <Button type="button" variant="quiet" onClick={start} disabled={disabled || phase !== "ready"}><Mic size={18} aria-hidden="true" /> {label}</Button>}
      {phase === "recording" && <span role="timer" aria-label="Recording duration">0:{String(elapsed).padStart(2, "0")} / 0:{voiceSeconds}</span>}
    </div>
    <div role="status">
      {phase === "recording" && "Recording. Speak now."}
      {phase === "permission" && "Waiting for microphone permission."}
      {phase === "preparing" && "Preparing your recording…"}
    </div>
    {error && <p role="alert">{error}</p>}
  </div>;
}
