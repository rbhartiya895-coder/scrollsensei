"use client";

import { BookOpen, Headphones, Languages, Shapes } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { useLanguage } from "@/components/i18n/language-provider";
import { useProfile } from "@/components/profile/profile-provider";
import { Button } from "@/components/ui/button";
import type { AudioTrack } from "@/lib/audio/contracts";
import type { AnswerFeedback, ChapterReward, LessonView } from "@/lib/lessons/contracts";
import { lessonLanguages, writtenLanguage, type LessonLanguage } from "@/lib/lessons/languages";
import type { SavedVoiceNote } from "@/lib/lessons/voice-contracts";
import type { LessonAudioSource } from "./lesson-audio";
import { VoiceCoach } from "./voice-coach";
import { DemoVoicePractice, VoicePractice, type VoiceExample } from "./voice-practice";
import { LessonQuiz } from "./lesson-quiz";
import { LessonReading, type LearningMode } from "./lesson-reading";

const learningModes = { Read: BookOpen, Visual: Shapes, Listen: Headphones } satisfies Record<LearningMode, typeof BookOpen>;

type Language = LessonLanguage | "original";
type TranslationResult = { language: LessonLanguage; lesson: LessonView | null; error?: string };

export function LessonWorkspace({ original, originalAudio, liveEnabled = false, reviewEnabled = false, coachEnabled = false, answers, reward, demo, note }: {
  original: LessonView;
  originalAudio: LessonAudioSource;
  liveEnabled?: boolean;
  reviewEnabled?: boolean;
  coachEnabled?: boolean;
  answers: Record<string, AnswerFeedback>;
  reward?: ChapterReward | null;
  demo?: { lessons: Record<LessonLanguage, LessonView>; audio: Record<LessonLanguage, AudioTrack>; voice: VoiceExample };
  note?: { savedNote: SavedVoiceNote | null; notesUnavailable: boolean };
}) {
  const profile = useProfile();
  const preferred = profile.state.status === "ready" ? profile.state.profile.preferred_language : "hinglish";
  const [mode, setMode] = useState<LearningMode>("Read");
  const [playing, setPlaying] = useState(false);
  const { language: interfaceLanguage } = useLanguage();
  const [chosen, setLanguage] = useState<Language | null>(null);
  // The demo follows the EN/HI switch until the reader picks a lesson language here.
  const written = writtenLanguage(original.narration);
  const originalName = written ? lessonLanguages[written] : "English + Hindi";
  // A reader picks English or Hindi when making a one-language lesson, so it opens the way it was made.
  const asMade = preferred === "hinglish" || (written !== null && (preferred === "en" || preferred === "hi"));
  const [initial] = useState<Language>(asMade ? "original" : preferred);
  const language = chosen ?? (demo ? interfaceLanguage === "hi" ? "hi" : "original" : initial);
  const [remote, setRemote] = useState<TranslationResult | null>(null);
  const [making, setMaking] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const languageId = useId();
  const endpoint = `/api/lessons/${original.id}`;
  const localized = language === "original" ? null :
    demo ? demo.lessons[language] : remote?.language === language ? remote.lesson : null;
  const storedLanguage = language === "original" ? written ?? "hinglish" : language;
  const checking = !demo && language !== "original" && remote?.language !== language;
  const translationError = remote?.language === language ? remote.error : undefined;

  useEffect(() => {
    if (demo || language === "original") return;
    const abort = new AbortController();
    const load = async () => {
      try {
        const response = await fetch(`${endpoint}/translation?lang=${language}`, {
          cache: "no-store", signal: AbortSignal.any([abort.signal, AbortSignal.timeout(12_000)]),
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.message);
        if (!abort.signal.aborted) setRemote({ language, lesson: body.lesson });
      } catch (reason) {
        if (!abort.signal.aborted) {
          setRemote({ language, lesson: null, error: reason instanceof Error && reason.name === "Error" ? reason.message : "Could not check this translation." });
        }
      }
    };
    void load();
    return () => abort.abort();
  }, [language, endpoint, demo]);

  async function generate() {
    if (language === "original" || making) return;
    setMaking(true);
    try {
      const response = await fetch(`${endpoint}/translation?lang=${language}`, {
        method: "POST", cache: "no-store", signal: AbortSignal.timeout(116_000),
      });
      const body = await response.json();
      if (!response.ok || !body.lesson) throw new Error(body.message || "Could not load the translation.");
      setRemote({ language, lesson: body.lesson });
    } catch (reason) {
      setRemote({ language, lesson: null, error: reason instanceof Error && reason.name === "Error" ? reason.message : "Could not complete translation." });
    } finally {
      setMaking(false);
    }
  }

  async function saveLanguage() {
    const error = await profile.saveProfile({ preferred_language: storedLanguage });
    setSaveMessage(error || "Default lesson language saved.");
  }

  const shownLanguage = localized && language !== "original" ? language : undefined;
  const demoTrack = shownLanguage && demo?.audio[shownLanguage];
  // Never play one language under another one's name: a missing translation has no narration yet.
  const missing = !demo && !checking && language !== "original" && !localized ? language : null;
  const textLanguage = shownLanguage ?? written ?? undefined;
  const audio = checking || missing ? undefined : !shownLanguage ? originalAudio : demoTrack ? { demo: demoTrack } :
    { endpoint: `${endpoint}/audio?lang=${shownLanguage}`, liveEnabled };
  const lesson = localized || original;

  return <>
    <section className="lesson-language-panel" aria-busy={checking || making}>
      <div className="lesson-language-controls">
        <Languages size={22} aria-hidden="true" />
        <label htmlFor={languageId}>Lesson language</label>
        <select id={languageId} value={language} disabled={making} onChange={(event) => {
          setRemote(null);
          setLanguage(event.target.value as Language);
          setSaveMessage("");
        }}>
          <option value="original">{originalName} (original)</option>
          {Object.entries(lessonLanguages).filter(([code]) => code !== written).map(([code, name]) => <option value={code} key={code}>{name}</option>)}
        </select>
        {profile.state.status === "ready" && <Button variant="quiet" type="button"
          disabled={profile.saving || preferred === storedLanguage} onClick={saveLanguage}>
          {preferred === storedLanguage ? "Profile default" : "Set as profile default"}
        </Button>}
      </div>
      <div className="lesson-language-status" role="status">
        {making ? "Translating your lesson. The original stays available while you wait." :
          checking ? "Checking for a saved translation…" :
          shownLanguage ? `Showing ${lessonLanguages[shownLanguage]}.` :
          translationError ?? ""}
        {saveMessage && <p>{saveMessage}</p>}
      </div>
      {missing && <div className="lesson-language-missing">
        <p><strong>This lesson isn’t in {lessonLanguages[missing]} yet.</strong> It was made in {originalName}, so that is the text below.
          {liveEnabled ? ` Translate it to read and listen in ${lessonLanguages[missing]}.` : " New translations are paused."}</p>
        <div className="action-row">
          {liveEnabled && <Button type="button" disabled={making} onClick={generate}>{making ? "Translating…" : `Translate to ${lessonLanguages[missing]}`}</Button>}
          <Button type="button" variant="quiet" disabled={making} onClick={() => setLanguage("original")}>Stay in {originalName}</Button>
        </div>
      </div>}
    </section>
    <div className="learning-modes" role="group" aria-label="Learning mode">
      {(Object.keys(learningModes) as LearningMode[]).map((item) => {
        const Icon = learningModes[item];
        return <Button key={item} type="button" variant={mode === item ? "raised" : "quiet"}
          aria-pressed={mode === item} onClick={() => {
            if (item !== "Listen") setPlaying(false);
            setMode(item);
          }}><Icon size={19} aria-hidden="true" />{item}</Button>;
      })}
    </div>
    <div key={shownLanguage ?? "original"} className="lesson-language-content">
      <LessonReading lesson={lesson} audio={audio} language={textLanguage} mode={mode} missing={missing && lessonLanguages[missing]}
        checkingAudio={checking} playOnLoad={playing} onPlaybackChange={setPlaying} />
    </div>
    {demo ? <DemoVoicePractice example={demo.voice} /> : note && <VoicePractice lessonId={original.id}
      language={textLanguage ?? "en"} liveEnabled={liveEnabled} {...note}
      review={reviewEnabled ? { takeaways: lesson.takeaways, lessonLanguage: textLanguage } : undefined} />}
    {coachEnabled && !demo && <VoiceCoach lessonId={original.id} lesson={lesson} language={shownLanguage ?? written} />}
    <LessonQuiz lesson={lesson} answers={answers} reward={reward} language={textLanguage} answerUrl={demo ? "/api/demo/answer" : undefined} />
  </>;
}
