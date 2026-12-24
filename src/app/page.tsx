import { ArrowDown, FileUp, Headphones, Zap } from "lucide-react";
import habits from "@/assets/chapter-habits.webp";
import focus from "@/assets/chapter-focus.webp";
import resilience from "@/assets/chapter-resilience.webp";
import { PlayerProgress } from "@/components/profile/profile-card";
import { ChapterCard } from "@/components/learning/chapter-card";
import { SenseiMascot } from "@/components/sensei/sensei-mascot";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import quotes from "@/config/sensei-quotes.json";

const chapters = [
  { title: "The Power of Small Habits", illustration: habits },
  { title: "The Science of Focus", illustration: focus },
  { title: "The Art of Resilience", illustration: resilience },
];

export default function HomePage() {
  return (
    <main className="shell home" id="main-content" tabIndex={-1}>
      <Card as="section" className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <h1 id="hero-title">
            <span>Quit doomscrolling.</span>
            <span>Start leveling up.</span>
          </h1>
          <p>{quotes.home.hero}</p>
          <ButtonLink href="#sample-chapters">
            Explore chapters <ArrowDown size={19} aria-hidden="true" />
          </ButtonLink>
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
          <p>Three planned chapters. Lessons and PDFs are still in development.</p>
        </div>
        <ul className="chapter-list">
          {chapters.map((chapter) => (
            <li key={chapter.title}><ChapterCard {...chapter} /></li>
          ))}
        </ul>
      </section>

      <Card as="section" className="upload-preview" aria-labelledby="upload-title">
        <div className="upload-icon" aria-hidden="true"><FileUp size={27} /></div>
        <div>
          <h2 id="upload-title">Bring your own PDF</h2>
          <p>Upload a PDF chapter to turn it into a three-minute lesson.</p>
        </div>
        <Badge tone="accent" className="upload-status">Coming in the next milestone</Badge>
      </Card>
    </main>
  );
}
