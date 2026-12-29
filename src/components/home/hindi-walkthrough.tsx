"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useText } from "@/components/i18n/language-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cueAt, walkthroughDub } from "@/lib/audio/walkthrough";

export function HindiWalkthrough() {
  const text = useText().hindiDub;
  const media = useRef<HTMLAudioElement>(null);
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const active = cueAt(position);

  useEffect(() => {
    const audio = media.current;
    return () => audio?.pause();
  }, []);

  async function toggle() {
    const audio = media.current;
    if (!audio) return;
    if (!audio.paused) return audio.pause();
    if (failed) audio.load();
    setFailed(false);
    try {
      await audio.play();
    } catch (reason) {
      if (!(reason instanceof DOMException) || reason.name !== "AbortError") setFailed(true);
    }
  }

  return <Card as="section" className="hindi-dub" aria-labelledby="hindi-dub-title">
    <audio ref={media} src={walkthroughDub.url} preload="none"
      onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)}
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
      onEnded={() => { setPlaying(false); setPosition(0); }}
      onError={() => { setPlaying(false); setFailed(true); }} />
    <Button className="hindi-dub-play" aria-label={playing ? text.pause : text.play} onClick={() => void toggle()}>
      {playing ? <Pause size={22} aria-hidden="true" /> : <Play size={22} aria-hidden="true" />}
    </Button>
    <div className="hindi-dub-body">
      <h2 id="hindi-dub-title">{text.title[0]} / <span lang="hi">{text.title[1]}</span></h2>
      <p className="hindi-dub-line" lang="hi" data-playing={playing}><span key={active}>{walkthroughDub.cues[active].text}</span></p>
      <Progress label={text.progress} value={Math.round(position)} max={Math.round(walkthroughDub.duration)} />
      {failed && <p role="alert">{text.failed}</p>}
      <details>
        <summary>{text.transcript}</summary>
        <ol lang="hi">{walkthroughDub.cues.map((cue, index) =>
          <li key={cue.start} aria-current={playing && index === active ? "true" : undefined}>{cue.text}</li>)}</ol>
      </details>
      <p className="hindi-dub-credit">{text.credit}</p>
    </div>
  </Card>;
}
