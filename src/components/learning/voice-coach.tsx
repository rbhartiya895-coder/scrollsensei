"use client";

import { MessagesSquare, Mic, MicOff, PhoneOff } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useLanguage, useText } from "@/components/i18n/language-provider";
import { SenseiCompanion } from "@/components/sensei/sensei-companion";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { coachContext, coachSeconds } from "@/lib/lessons/coach-contracts";
import { startCoachSession, type CoachEnd, type CoachPhase, type CoachSession, type StartCoach } from "@/lib/lessons/coach-session";
import type { LessonView } from "@/lib/lessons/contracts";
import type { LessonLanguage } from "@/lib/lessons/languages";

type Caption = { role: "user" | "bot"; text: string };
type Stage = "closed" | "consent" | CoachPhase;

/** Live practice with Sensei. It never touches grades, Elo, streaks or lesson progress. */
export function VoiceCoach({ lessonId, lesson, language, start = startCoachSession }: {
  lessonId: string;
  lesson: Pick<LessonView, "title" | "takeaways" | "practicalAction" | "narration">;
  language: LessonLanguage | null;
  start?: StartCoach;
}) {
  const { language: interfaceLanguage } = useLanguage();
  const text = useText().voiceCoach;
  const [stage, setStage] = useState<Stage>("closed");
  const [adult, setAdult] = useState(false);
  const [captions, setCaptions] = useState<Caption[]>([]);
  const [remaining, setRemaining] = useState(coachSeconds);
  const [muted, setMuted] = useState(false);
  const [outcome, setOutcome] = useState<CoachEnd | null>(null);
  const session = useRef<CoachSession | null>(null);
  const log = useRef<HTMLOListElement>(null);
  const focus = useRef<HTMLHeadingElement>(null);
  const adultId = useId();
  const live = stage !== "closed" && stage !== "consent";

  useEffect(() => () => session.current?.end(), []);
  // The control that was pressed disappears between steps, so focus moves to the heading.
  useEffect(() => {
    if (stage === "consent" || stage === "connecting" || outcome) focus.current?.focus();
  }, [stage, outcome]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [captions]);

  function begin() {
    if (!adult || session.current) return;
    // Narration left playing would be picked up by the microphone.
    document.querySelectorAll("audio").forEach((audio) => audio.pause());
    setCaptions([]);
    setRemaining(coachSeconds);
    setMuted(false);
    setOutcome(null);
    session.current = start(lessonId, coachContext(lesson, language), {
      onPhase: setStage,
      onCaption: (role, spoken) => setCaptions((shown) => [...shown, { role, text: spoken }]),
      onRemaining: setRemaining,
      onEnd: (reason) => {
        session.current = null;
        setStage("closed");
        setAdult(false);
        setOutcome(reason);
      },
    });
  }

  function toggleMute() {
    session.current?.setMuted(!muted);
    setMuted(!muted);
  }

  const clock = `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`;

  return <Card as="section" className="voice-practice voice-coach" lang={interfaceLanguage} aria-label={text.title}>
    <h2 ref={focus} tabIndex={-1}><MessagesSquare aria-hidden="true" /> {text.title}</h2>
    {!live && <p>{text.intro}</p>}
    {!live && outcome && <p role="status" className="coach-outcome">{text.ends[outcome]}</p>}

    {stage === "closed" && <Button onClick={() => { setOutcome(null); setStage("consent"); }}><Mic size={18} aria-hidden="true" /> {text.open}</Button>}

    {stage === "consent" && <div className="coach-consent">
      <h3>{text.before}</h3>
      <ul>{text.terms.map((term) => <li key={term}>{term}</li>)}</ul>
      <label htmlFor={adultId}><input id={adultId} type="checkbox" checked={adult} onChange={(event) => setAdult(event.target.checked)} /> {text.adult}</label>
      <div className="voice-controls">
        <Button disabled={!adult} onClick={begin}><Mic size={18} aria-hidden="true" /> {text.start}</Button>
        <Button variant="quiet" onClick={() => { setAdult(false); setStage("closed"); }}>{text.cancel}</Button>
      </div>
    </div>}

    {live && <div className="coach-live" data-phase={stage}>
      <div className="coach-stage">
        <SenseiCompanion mood={stage === "speaking" ? "happy" : stage === "listening" ? "idle" : "think"}
          line={stage === "listening" && muted ? text.mutedLine : text.phases[stage]} />
        <span className="coach-meter" aria-hidden="true">{[0, 1, 2, 3, 4].map((bar) => <span key={bar} />)}</span>
        {stage !== "connecting" && <span role="timer" aria-label={text.timeLeft}>{clock}</span>}
      </div>
    </div>}

    {captions.length > 0 && <ol ref={log} className="coach-captions" role="log" aria-label={text.captions} tabIndex={0}>
      {captions.map((caption, index) => <li key={index} data-role={caption.role}>
        <strong>{caption.role === "user" ? text.you : text.sensei}</strong> <span lang={language ?? undefined}>{caption.text}</span>
      </li>)}
    </ol>}

    {live && <div className="voice-controls">
      <Button variant="quiet" disabled={stage === "connecting" || stage === "closing"} onClick={toggleMute}>
        {muted ? <MicOff size={18} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />} {muted ? text.unmute : text.mute}
      </Button>
      <Button onClick={() => session.current?.end()}><PhoneOff size={18} aria-hidden="true" /> {text.end}</Button>
    </div>}
    {!live && captions.length > 0 && <p className="library-search-note">{text.notSaved}</p>}
  </Card>;
}
