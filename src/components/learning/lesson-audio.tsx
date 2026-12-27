"use client";

import { AudioLines, Pause, Play, RotateCcw, RotateCw } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import type { AudioState, AudioTrack } from "@/lib/audio/contracts";
import { lessonLanguages, type LessonLanguage } from "@/lib/lessons/languages";

export type LessonAudioSource =
  | { demo: AudioTrack }
  | { endpoint: string; liveEnabled: boolean };

async function requestState(endpoint: string, signal: AbortSignal, method = "GET"): Promise<AudioState> {
  const response = await fetch(endpoint, { method, signal, cache: "no-store" });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) throw new Error(body?.message ?? "Could not check the narration. Try again.");
  return body;
}

function formatTime(seconds: number) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function TrackPlayer({ track, onSegment, onRefresh, storageKey, playOnLoad, onPlaybackChange }: {
  track: AudioTrack; onSegment: (index: number) => void; onRefresh?: () => Promise<string>; storageKey: string;
  playOnLoad: boolean; onPlaybackChange: (playing: boolean) => void;
}) {
  const media = useRef<HTMLAudioElement>(null);
  const savedPosition = useRef<number | null>(null);
  const initialized = useRef(false);
  const storedSecond = useRef(-1);
  const [position, setPosition] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [error, setError] = useState(false);
  const barCount = 32;
  const progress = position / track.duration;

  useEffect(() => {
    const audio = media.current;
    return () => audio?.pause();
  }, []);

  useEffect(() => {
    if (!media.current) return;
    // Start loading after hydration so even a warm cache cannot fire metadata
    // events before the player can restore the saved position.
    initialized.current = false;
    media.current.src = track.url;
  }, [track.url]);

  function updateTime(time: number) {
    const next = Math.min(Math.max(0, time), track.duration);
    setPosition(next);
    onSegment(track.segmentStarts.findLastIndex((start) => start <= next));
    savedPosition.current = next;
    const second = Math.floor(next);
    if (storedSecond.current !== second) {
      storedSecond.current = second;
      try { sessionStorage.setItem(storageKey, String(next < track.duration - 0.25 ? next : 0)); } catch { /* optional */ }
    }
  }

  function loaded(audio: HTMLAudioElement) {
    if (savedPosition.current === null) {
      let previous = 0;
      try { previous = Number(sessionStorage.getItem(storageKey)); } catch { /* optional */ }
      savedPosition.current = Number.isFinite(previous) && previous < track.duration - 0.25 ? Math.max(previous, 0) : 0;
    }
    audio.playbackRate = speed;
    audio.currentTime = savedPosition.current;
    initialized.current = true;
    updateTime(audio.currentTime);
    if (playOnLoad && audio.paused) void audio.play().catch(() => onPlaybackChange(false));
  }

  function seek(time: number) {
    const audio = media.current;
    if (!audio || error) return;
    audio.currentTime = Math.min(track.duration, Math.max(0, time));
    updateTime(audio.currentTime);
  }

  async function toggle() {
    const audio = media.current;
    if (!audio) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    setError(false);
    try {
      await audio.play();
    } catch (reason) {
      if (!(reason instanceof DOMException) || reason.name !== "AbortError") setError(true);
    }
  }

  async function retry() {
    setError(false);
    setBuffering(true);
    try {
      if (!onRefresh || await onRefresh() === track.url) {
        initialized.current = false;
        media.current?.load();
      }
    } catch {
      setError(true);
      setBuffering(false);
    }
  }

  return <>
    <audio ref={media} preload="metadata"
      onLoadedMetadata={(event) => loaded(event.currentTarget)}
      onTimeUpdate={(event) => {
        if (initialized.current) updateTime(event.currentTarget.currentTime);
      }}
      onPlaying={() => { setPlaying(true); onPlaybackChange(true); setBuffering(false); }}
      onPause={() => { setPlaying(false); onPlaybackChange(false); setBuffering(false); }}
      onEnded={() => { setPlaying(false); onPlaybackChange(false); setBuffering(false); }}
      onWaiting={() => setBuffering(true)}
      onCanPlay={() => setBuffering(false)}
      onError={() => { setError(true); setPlaying(false); setBuffering(false); }} />
    <div className="audio-waveform" aria-hidden="true" data-playing={playing && !buffering}>
      {Array.from({ length: barCount }, (_, index) => {
        const level = (track.waveform[index * 3] + track.waveform[index * 3 + 1] + track.waveform[index * 3 + 2]) / 3;
        const cursor = Math.min(barCount - 1, Math.floor(progress * barCount));
        return <span key={index} data-past={index < cursor} data-current={index === cursor}
          style={{ "--wave-height": `${Math.max(9, level)}%` } as CSSProperties} />;
      })}
    </div>
    <div className="audio-timeline">
      <input type="range" min={0} max={track.duration} step={0.1} value={position} disabled={error}
        aria-label="Playback position" aria-valuetext={`${formatTime(position)} of ${formatTime(track.duration)}`}
        onChange={(event) => seek(event.currentTarget.valueAsNumber)} />
      <div className="audio-times" aria-hidden="true"><span>{formatTime(position)}</span><span>{formatTime(track.duration)}</span></div>
    </div>
    <div className="audio-controls">
      <Button type="button" className="audio-skip" variant="quiet" aria-label="Back 10 seconds" disabled={error}
        onClick={() => seek((media.current?.currentTime ?? position) - 10)}><RotateCcw size={18} /><span>10</span></Button>
      <Button type="button" className="audio-play" aria-label={playing ? "Pause narration" : "Play narration"} disabled={error}
        onClick={() => void toggle()}>{playing ? <Pause size={20} /> : <Play size={20} />}{playing ? "Pause" : "Play"}</Button>
      <Button type="button" className="audio-skip" variant="quiet" aria-label="Forward 10 seconds" disabled={error}
        onClick={() => seek((media.current?.currentTime ?? position) + 10)}><RotateCw size={18} /><span>10</span></Button>
      <label className="audio-speed"><span>Speed</span>
        <select value={speed} onChange={(event) => {
          const rate = Number(event.currentTarget.value);
          setSpeed(rate);
          if (media.current) media.current.playbackRate = rate;
        }}>
          {[0.75, 1, 1.25, 1.5, 2].map((rate) => <option key={rate} value={rate}>{rate}×</option>)}
        </select>
      </label>
    </div>
    {buffering && !error && <p role="status">Buffering audio…</p>}
    {error && <div className="lesson-feedback"><p role="alert">Audio could not play.</p>
      <Button type="button" variant="quiet" onClick={() => void retry()}>Reload audio</Button>
    </div>}
  </>;
}

export function LessonAudio({ source, onSegment, language, playOnLoad, onPlaybackChange }: {
  source: LessonAudioSource; onSegment: (index: number) => void; language?: LessonLanguage;
  playOnLoad: boolean; onPlaybackChange: (playing: boolean) => void;
}) {
  const endpoint = "endpoint" in source ? source.endpoint : null;
  const liveEnabled = "liveEnabled" in source && source.liveEnabled;
  const [state, setState] = useState<AudioState | null>(() => "demo" in source ? { status: "ready", track: source.demo } : null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [revision, setRevision] = useState(0);
  const pending = state?.status === "generating";

  useEffect(() => {
    if (!endpoint) return;
    const address = endpoint;
    const stop = new AbortController();
    const deadline = Date.now() + 155_000;
    let timer: number;

    async function check() {
      try {
        const result = await requestState(address, AbortSignal.any([stop.signal, AbortSignal.timeout(22_000)]));
        if (stop.signal.aborted) return;
        setState(result);
        setError(null);
        if (result.status === "generating") {
          if (Date.now() < deadline) timer = window.setTimeout(check, 3500);
          else setError("Narration is taking longer than expected. Check its status again.");
        }
      } catch (reason) {
        if (!stop.signal.aborted) setError(reason instanceof Error && reason.name === "Error"
          ? reason.message : "Could not check the narration. Try again.");
      }
    }
    void check();
    return () => { stop.abort(); window.clearTimeout(timer); };
  }, [endpoint, revision]);

  async function generate() {
    if (!endpoint || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await requestState(endpoint, AbortSignal.timeout(145_000), "POST");
      setState(result);
      if (result.status === "generating") setRevision((value) => value + 1);
    } catch (reason) {
      setError(reason instanceof Error && reason.name === "Error" ? reason.message : "Could not confirm generation. Check the narration status.");
    } finally {
      setSubmitting(false);
    }
  }

  const loading = submitting || (!error && (!state || pending));
  return <div className="lesson-audio" role="group" aria-labelledby="lesson-audio-title" aria-busy={loading}>
    <div className="audio-header">
      <span className="audio-mark" aria-hidden="true"><AudioLines size={24} /></span>
      <div><h2 id="lesson-audio-title">Listen to the lesson</h2>
        <p>Bulbul narration · {language ? <span lang={language}>{lessonLanguages[language]}</span> : "English & Hindi"}</p>
      </div>
    </div>
    {state?.status === "ready" && <TrackPlayer track={state.track} onSegment={onSegment}
      playOnLoad={playOnLoad} onPlaybackChange={onPlaybackChange}
      storageKey={`scrollsensei:audio:${endpoint ?? (language ? state.track.url : "demo")}`}
      onRefresh={endpoint ? async () => {
        const next = await requestState(endpoint, AbortSignal.timeout(22_000));
        if (next.status !== "ready") throw new Error("Narration unavailable");
        setState(next);
        return next.track.url;
      } : undefined} />}
    {loading && <div className="lesson-loading" role="status">
      <span>{submitting || pending ? "Preparing narrated audio…" : "Checking for saved audio…"}</span>
      <div className="lesson-shimmer" aria-hidden="true" />
    </div>}
    {!loading && error && <div className="lesson-feedback"><p role="alert">{error}</p>
      <Button type="button" variant="quiet" onClick={() => { setError(null); setRevision((value) => value + 1); }}>Check narration status</Button>
    </div>}
    {!loading && state?.status === "failed" && !error && <p role="alert">{state.message}</p>}
    {!loading && !error && (state?.status === "missing" || state?.status === "failed") &&
      (liveEnabled
        ? <Button type="button" onClick={() => void generate()}>Generate narration</Button>
        : <p>New narration generation is paused.</p>)}
  </div>;
}
