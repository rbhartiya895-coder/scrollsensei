import { LessonWorkspace } from "@/components/learning/lesson-workspace";
import { ButtonLink } from "@/components/ui/button";
import narration from "@/config/demo-narration.json";
import tamilNarration from "@/config/demo-narration-ta.json";
import demoVoice from "@/config/demo-voice.json";
import { demoLesson, localizedDemoLessons } from "@/lib/lessons/demo";

export const metadata = { title: "Free demo lesson | ScrollSensei" };

export default function DemoPage() {
  return <main id="main-content" className="shell lesson-page" tabIndex={-1}>
    <ButtonLink href="/" variant="quiet">Back to home</ButtonLink>
    <p>Free demo lesson · 5 practice questions</p>
    <LessonWorkspace original={demoLesson} answers={{}}
      originalAudio={{ demo: { ...narration, url: "/audio/bookmark-for-tomorrow.wav" } }}
      demo={{ lessons: localizedDemoLessons, voice: demoVoice,
        audio: { ta: { ...tamilNarration, url: "/audio/bookmark-for-tomorrow-ta.wav" } } }} />
  </main>;
}
