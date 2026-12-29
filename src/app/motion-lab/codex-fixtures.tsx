"use client";

import { useId, useRef, useState } from "react";
import { LibrarySearch, type SearchLibrary } from "@/components/library/library-search";
import { RecallReview, type RequestReview } from "@/components/learning/recall-review";
import { VoiceCoach } from "@/components/learning/voice-coach";
import { Card } from "@/components/ui/card";
import type { CoachEnd, StartCoach } from "@/lib/lessons/coach-session";
import type { LibrarySearchError } from "@/lib/library/search-contracts";
import fixtures from "../../../docs/fixtures/library-search.json";

const pause = () => new Promise((resolve) => window.setTimeout(resolve, 700));
const refused = (code: string): Awaited<ReturnType<SearchLibrary>> => ({ ok: false, code: code as LibrarySearchError["code"] });

const searches: Record<string, Awaited<ReturnType<SearchLibrary>>> = {
  "Results": { ok: true, body: fixtures.results.body },
  "Only newest chapters": { ok: true, body: { ...fixtures.results.body, searched: 20, scopeLimited: true } },
  "No chapters": { ok: true, body: fixtures.empty.body },
  "Paused": refused(fixtures.paused.body.code),
  "Cooldown": refused(fixtures.cooldown.body.code),
  "Daily limit": refused(fixtures.dailyLimit.body.code),
  "Timed out": refused("provider_timeout"),
  "Signed out": refused("signed_out"),
};

const reviews: Record<string, Awaited<ReturnType<RequestReview>>> = {
  "Second takeaway": { review: { mode: "targeted", takeawayIndex: 1 } },
  "General review": { review: { mode: "general" } },
  "Paused": { error: "paused" },
  "Busy": { error: "busy" },
  "Limit reached": { error: "limit" },
  "Unavailable": { error: "unavailable" },
};

const coachLesson = {
  title: "Small reading habits", practicalAction: "Read one page tomorrow.",
  narration: [{ language: "en" as const, text: "A small habit grows when it follows something you already do." }],
};
const coachEnds: CoachEnd[] = ["finished", "time", "dropped", "microphone", "paused", "busy", "limit", "unavailable"];

/** A scripted Sensei. It opens no microphone and contacts nobody. */
function scriptedCoach(reason: CoachEnd): StartCoach {
  return (_lessonId, context, events) => {
    let ended = false;
    let left = 170;
    const finish = (result: CoachEnd) => {
      if (ended) return;
      ended = true;
      timers.forEach(window.clearTimeout);
      window.clearInterval(clock);
      events.onEnd(result);
    };
    const refused = ["microphone", "paused", "busy", "limit", "unavailable"].includes(reason);
    events.onPhase("connecting");
    const step = (after: number, run: () => void) => window.setTimeout(() => { if (!ended) run(); }, after);
    const clock = window.setInterval(() => { if (!refused) events.onRemaining(--left); }, 1_000);
    const timers = refused ? [step(1_200, () => finish(reason))] : [
      step(900, () => { events.onPhase("speaking"); events.onCaption("bot", context.initial_bot_message); }),
      step(3_500, () => events.onPhase("listening")),
      step(5_500, () => events.onCaption("user", "A small habit works when I attach it to something I already do every day.")),
      step(6_200, () => { events.onPhase("speaking"); events.onCaption("bot", "Nicely put. What would you attach your reading to tomorrow morning?"); }),
      step(9_000, () => events.onPhase("listening")),
      ...(reason === "finished" ? [] : [step(11_000, () => finish(reason))]),
    ];
    return { end: () => finish("finished"), setMuted: () => {} };
  };
}

function Picker({ label, names, value, onChange }: { label: string; names: string[]; value: string; onChange: (name: string) => void }) {
  const id = useId();
  return <p className="library-actions"><label htmlFor={id}>{label}</label>
    <select id={id} className="fixture-picker" value={value} onChange={(event) => onChange(event.target.value)}>{names.map((name) => <option key={name}>{name}</option>)}</select></p>;
}

/** Library search and recall review with invented answers. Nothing here reaches the app's routes or Sarvam. */
export function CodexFixtures({ takeaways }: { takeaways: string[] }) {
  const [search, setSearch] = useState("Results");
  const [review, setReview] = useState("Second takeaway");
  const [recall, setRecall] = useState("I will read a page after my morning tea.");
  const [coach, setCoach] = useState<string>("finished");
  const field = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  return <>
    <h2>Voice coach</h2>
    <Picker label="Sample ending" names={coachEnds} value={coach} onChange={setCoach} />
    <VoiceCoach key={coach} lessonId="motion-lab" lesson={{ ...coachLesson, takeaways }} language="en" start={scriptedCoach(coach as CoachEnd)} />
    <h2>Library search</h2>
    <Picker label="Sample answer" names={Object.keys(searches)} value={search} onChange={setSearch} />
    <LibrarySearch key={search} request={async () => { await pause(); return searches[search]; }} />
    <h2>Recall review</h2>
    <Picker label="Sample suggestion" names={Object.keys(reviews)} value={review} onChange={setReview} />
    <Card className="voice-practice">
      <div className="voice-form">
        <label htmlFor={id}>Your recall transcript</label>
        <textarea ref={field} id={id} rows={3} value={recall} onChange={(event) => setRecall(event.target.value)} />
      </div>
      <RecallReview key={review} lessonId="motion-lab" transcript={recall} language="en" takeaways={takeaways}
        onPractise={() => field.current?.focus()} request={async () => { await pause(); return reviews[review]; }} />
    </Card>
  </>;
}
