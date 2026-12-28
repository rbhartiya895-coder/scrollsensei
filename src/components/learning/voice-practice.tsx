"use client";

import { AudioLines, NotebookPen } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { LessonLanguage } from "@/lib/lessons/languages";
import { voiceSeconds, voiceTextLimit, type RecallFeedback, type SavedVoiceNote } from "@/lib/lessons/voice-contracts";
import { RecallReview } from "./recall-review";
import { VoiceRecorder } from "./voice-recorder";

export type VoiceExample = { transcript: string; dictated: string; feedback: RecallFeedback };

function Feedback({ feedback }: { feedback: RecallFeedback }) {
  return <div className="lesson-answer voice-result" role="status">
    <p><strong>What you understood</strong> {feedback.understood}</p>
    <p><strong>Next step</strong> {feedback.nextStep}</p>
  </div>;
}

export function DemoVoicePractice({ example }: { example: VoiceExample }) {
  const [mode, setMode] = useState<"recall" | "notes" | null>(null);
  return <Card className="voice-practice">
    <h2><AudioLines aria-hidden="true" /> Voice practice demo</h2>
    <p>Hear a prerecorded synthetic speech sample. The transcript, feedback and cleaned note are saved Sarvam results.</p>
    <div className="voice-controls">
      <Button type="button" variant="quiet" aria-pressed={mode === "recall"} onClick={() => setMode("recall")}>Try Voice Recall example</Button>
      <Button type="button" variant="quiet" aria-pressed={mode === "notes"} onClick={() => setMode("notes")}>Try Voice Notes example</Button>
    </div>
    {mode && <VoiceExampleContent key={mode} mode={mode} example={example} />}
  </Card>;
}

function VoiceExampleContent({ mode, example }: { mode: "recall" | "notes"; example: VoiceExample }) {
  const [text, setText] = useState(mode === "recall" ? example.transcript : example.dictated);
  const [confirmed, setConfirmed] = useState(false);
  const id = useId();
  return <div className="voice-form voice-result">
    <audio src="/audio/reading-voice-example.wav" controls preload="none" aria-label="Play the prerecorded example" />
    <label htmlFor={id}>{mode === "recall" ? "Sample transcript · Saaras v4" : "Sample cleaned note · Sarvam Dictate"}</label>
    <textarea id={id} rows={3} value={text} maxLength={voiceTextLimit} onChange={(event) => {
      setText(event.target.value);
      setConfirmed(false);
    }} />
    {mode === "recall" ? <>
      <Button type="button" disabled={!text.trim()} onClick={() => setConfirmed(true)}>Show prerecorded feedback</Button>
      {confirmed && <><p>Example feedback for the original recording.</p><Feedback feedback={example.feedback} /></>}
    </> : <p>Edits here are only for practice.</p>}
  </div>;
}

async function voiceRequest<T>(url: string, body: Blob | object, method: "POST" | "PUT" = "POST"): Promise<T> {
  const wav = body instanceof Blob;
  const response = await fetch(url, {
    method, cache: "no-store", signal: AbortSignal.timeout(50_000),
    headers: { "content-type": wav ? "audio/wav" : "application/json" },
    body: wav ? body : JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload) throw new Error(payload?.message ?? "Could not complete the request. Try again.");
  return payload;
}

type Mode = "recall" | "dictate";
type ReviewSource = { takeaways: string[]; lessonLanguage?: LessonLanguage };

function Exercise({ mode, lessonId, liveEnabled, language, savedNote, notesUnavailable, review }: {
  mode: Mode; lessonId: string; liveEnabled: boolean; language: LessonLanguage;
  savedNote?: SavedVoiceNote | null; notesUnavailable?: boolean; review?: ReviewSource;
}) {
  const [clip, setClip] = useState<Blob | null>(null);
  const [playback, setPlayback] = useState("");
  const [text, setText] = useState(savedNote?.text ?? "");
  const [lastSaved, setLastSaved] = useState(savedNote?.text ?? "");
  const [feedback, setFeedback] = useState<RecallFeedback | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const endpoint = `/api/lessons/${lessonId}/voice`;
  const note = mode === "dictate";
  const title = note ? "Voice Notes" : "Voice Recall";

  useEffect(() => () => {
    if (playback) URL.revokeObjectURL(playback);
  }, [playback]);

  function attachRecording(recording: Blob | null) {
    setClip(recording);
    setPlayback(recording ? URL.createObjectURL(recording) : "");
  }

  async function run<T>(label: string, request: () => Promise<T>, receive: (result: T) => void) {
    if (pending) return;
    setMessage("");
    setError("");
    setPending(label);
    try {
      receive(await request());
    } catch (reason) {
      setError(reason instanceof Error && reason.name === "Error" ? reason.message : "The request could not finish. Try again.");
    } finally {
      setPending(null);
    }
  }

  function transcribe() {
    if (!clip) return;
    void run(note ? "Cleaning your recording…" : "Transcribing your recording…",
      () => voiceRequest<{ text: string; warning?: string }>(`${endpoint}/${mode}`, clip), (result) => {
        setText(result.text);
        setFeedback(null);
        setMessage(result.warning ?? (note ? "Cleaned note ready to edit." : "Transcript ready to review."));
      });
  }

  function submit() {
    if (note) {
      void run("Saving note…", () => voiceRequest<SavedVoiceNote>(`${endpoint}/notes`, { text }, "PUT"), (result) => {
        setLastSaved(result.text);
        setText(result.text);
        setMessage("Note saved to this lesson.");
      });
    } else {
      void run("Getting feedback…", () => voiceRequest<RecallFeedback>(`${endpoint}/feedback`, {
        transcript: text, language,
      }), setFeedback);
    }
  }

  return <Card as="section" className="voice-practice" aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`}>{note ? <NotebookPen aria-hidden="true" /> : <AudioLines aria-hidden="true" />}{title}</h2>
    <p>{note ? "Keep a reading note with this lesson." : "In your own words, explain one idea you learned and how you could use it."}</p>
    {notesUnavailable ? <p role="alert">Saved notes could not be loaded. Reload the lesson before editing a note.</p> : <>
      {liveEnabled ? <>
        <p>Record up to {voiceSeconds} seconds. Audio is sent to {note ? "Sarvam Dictate" : "Saaras v4"} when you submit the clip.</p>
        <VoiceRecorder label={`Record ${note ? "a reading note" : "your recall"}`} onRecording={attachRecording} disabled={Boolean(pending)} />
        {clip && playback && <div className="voice-controls">
          <audio controls src={playback} aria-label={`Play your ${title.toLowerCase()} recording`} />
          <Button type="button" variant="quiet" disabled={Boolean(pending)} onClick={transcribe}>
            {note ? "Clean up recording" : "Transcribe recording"}
          </Button>
        </div>}
      </> : <p>{note ? "Live dictation is paused. You can still type and save a note." : "Live transcription and feedback are paused. Try the example in the free demo."}</p>}
      {(note || liveEnabled) && <form className="voice-form" onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <label htmlFor={id}>{note ? "Your reading note" : "Your recall transcript"}</label>
        <textarea ref={field} id={id} rows={4} maxLength={voiceTextLimit} value={text} required disabled={Boolean(pending)}
          onChange={(event) => { setText(event.target.value); setMessage(""); setFeedback(null); }} />
        <Button type="submit" disabled={Boolean(pending) || !text.trim() || (note && text.trim() === lastSaved)}>
          {note ? "Save note" : "Confirm transcript and get feedback"}
        </Button>
      </form>}
      <div role="status" className="voice-status" data-busy={Boolean(pending)}>{pending || message}</div>
      {error && <p role="alert">{error}</p>}
      {feedback && <Feedback feedback={feedback} />}
      {review && liveEnabled && text.trim() && <RecallReview lessonId={lessonId} transcript={text} language={language} {...review}
        disabled={Boolean(pending)} onPractise={() => field.current?.focus()} />}
    </>}
  </Card>;
}

export function VoicePractice({ lessonId, liveEnabled, language, savedNote, notesUnavailable, review }: {
  lessonId: string; liveEnabled: boolean; language: LessonLanguage; savedNote: SavedVoiceNote | null; notesUnavailable: boolean;
  /** Present only while targeted recall review is switched on. */
  review?: ReviewSource;
}) {
  return <div className="lesson-voice">
    <Exercise key="recall" mode="recall" lessonId={lessonId} liveEnabled={liveEnabled} language={language} review={review} />
    <Exercise key="dictate" mode="dictate" lessonId={lessonId} liveEnabled={liveEnabled} language={language}
      savedNote={savedNote} notesUnavailable={notesUnavailable} />
  </div>;
}
