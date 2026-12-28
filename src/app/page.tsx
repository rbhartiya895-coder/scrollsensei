import { ArrowDown, Headphones, Zap } from "lucide-react";
import { redirect } from "next/navigation";
import type { CSSProperties } from "react";
import habits from "@/assets/chapter-habits.webp";
import focus from "@/assets/chapter-focus.webp";
import resilience from "@/assets/chapter-resilience.webp";
import { PlayerProgress } from "@/components/profile/profile-card";
import { ChapterCard } from "@/components/learning/chapter-card";
import { LearningWorkspace } from "@/components/learning/lesson-studio";
import { SenseiMascot } from "@/components/sensei/sensei-mascot";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import quotes from "@/config/sensei-quotes.json";
import { liveAiEnabled } from "@/lib/deployment";
import { getProfileState } from "@/lib/supabase/profiles";

const chapters = [
  { title: "The Power of Small Habits", illustration: habits },
  { title: "The Science of Focus", illustration: focus },
  { title: "The Art of Resilience", illustration: resilience },
];

export default async function HomePage() {
  if ((await getProfileState()).status === "onboarding") redirect("/onboarding");
  return (
    <main className="shell home" id="main-content" tabIndex={-1}>
      <Card as="section" className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <h1 id="hero-title">
            <span>Quit doomscrolling.</span>
            <span>Start leveling up.</span>
          </h1>
          <p>{quotes.home.hero}</p>
          <div className="hero-actions">
            <ButtonLink href="/demo">Try the free demo</ButtonLink>
            <ButtonLink href="#sample-chapters" variant="quiet">
              Explore chapters <ArrowDown size={19} aria-hidden="true" />
            </ButtonLink>
          </div>
        </div>
        <SenseiMascot />
      </Card>

      <div className="learning-grid">
        <PlayerProgress />

        <Card as="section" className="mission" aria-labelledby="mission-title">
          <h2 id="mission-title">Today’s learning mission</h2>
          <p>{quotes.home.mission}</p>
          <ol className="mission-steps">
            <li className="mission-step mission-bite">
              <Headphones size={26} aria-hidden="true" />
              <div>
                <h3>Bilingual bite <span>2 min</span></h3>
                <p>Read or listen to the chapter summary.</p>
              </div>
            </li>
            <li className="mission-step mission-blitz">
              <Zap size={26} aria-hidden="true" />
              <div>
                <h3>Chapter Blitz <span>1 min</span></h3>
                <p>Answer five quick questions.</p>
              </div>
            </li>
          </ol>
        </Card>
      </div>

      <section aria-labelledby="sample-chapters">
        <div className="chapter-intro">
          <h2 id="sample-chapters" tabIndex={-1}>Sample chapter previews</h2>
        </div>
        <ul className="chapter-list">
          {chapters.map((chapter, index) => (
            <li key={chapter.title} style={{ "--order": index } as CSSProperties}><ChapterCard {...chapter} /></li>
          ))}
        </ul>
      </section>

      <LearningWorkspace liveEnabled={liveAiEnabled()} />
    </main>
  );
}
