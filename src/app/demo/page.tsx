import { LessonWorkspace } from "@/components/learning/lesson-workspace";
import { ButtonLink } from "@/components/ui/button";
import narration from "@/config/demo-narration.json";
import localizedNarration from "@/config/demo-localized-audio.json";
import demoVoice from "@/config/demo-voice.json";
import { lessonLanguageCodes, type LessonLanguage } from "@/lib/lessons/languages";
import type { AudioTrack } from "@/lib/audio/contracts";
import { demoLesson, localizedDemoLessons } from "@/lib/lessons/demo";

const tracks = Object.fromEntries(lessonLanguageCodes.map((language) => [language, {
  ...localizedNarration[language], url: `/audio/bookmark-for-tomorrow-${language}.wav`,
}])) as Record<LessonLanguage, AudioTrack>;

export const metadata = { title: "Free demo lesson | ScrollSensei" };

export default function DemoPage() {
  return <main id="main-content" className="shell lesson-page" tabIndex={-1}>
    <ButtonLink href="/" variant="quiet" transitionTypes={["nav-back"]}>Back to home</ButtonLink>
    <p>Free demo lesson · 5 practice questions</p>
    <LessonWorkspace original={demoLesson} answers={{}}
      originalAudio={{ demo: { ...narration, url: "/audio/bookmark-for-tomorrow.wav" } }}
      demo={{ lessons: localizedDemoLessons, voice: demoVoice,
        audio: tracks }} />
  </main>;
}
