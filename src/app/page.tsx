import { ArrowDown, FileUp, Headphones, Zap } from "lucide-react";
import habits from "@/assets/chapter-habits.webp";
import focus from "@/assets/chapter-focus.webp";
import resilience from "@/assets/chapter-resilience.webp";
import { RankCard } from "@/components/gamification/rank-card";
import { Header } from "@/components/layout/header";
import { ChapterCard } from "@/components/learning/chapter-card";
import { SenseiMascot } from "@/components/sensei/sensei-mascot";
import ranks from "@/config/ranks.json";

const [startingRank, nextRank] = ranks;
const startingStreakDays = 0;

const chapters = [
  { title: "The Power of Small Habits", illustration: habits },
  { title: "The Science of Focus", illustration: focus },
  { title: "The Art of Resilience", illustration: resilience },
];

export default function HomePage() {
  return (
    <>
      <Header rank={startingRank.rank} streakDays={startingStreakDays} />

      <main className="shell home" id="main-content" tabIndex={-1}>
        <section className="hero panel" aria-labelledby="hero-title" data-theme="shonen-flame">
          <div className="hero-copy">
            <h1 id="hero-title">
              <span>Quit doomscrolling.</span>
              <span>Start leveling up.</span>
            </h1>
            <p>Your next level is one chapter away.</p>
            <a className="chapter-link" href="#sample-chapters">
              Explore chapters <ArrowDown size={19} aria-hidden="true" />
            </a>
          </div>
          <SenseiMascot />
        </section>

        <div className="learning-grid">
          <RankCard currentRank={startingRank} nextRank={nextRank} elo={startingRank.minElo} streakDays={startingStreakDays} />

          <section className="panel mission" aria-labelledby="mission-title">
            <h2 id="mission-title">Today’s learning mission</h2>
            <p>Three minutes to read, listen, and see what stuck.</p>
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
          </section>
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

        <section className="panel upload-preview" aria-labelledby="upload-title">
          <div className="upload-icon" aria-hidden="true"><FileUp size={27} /></div>
          <div>
            <h2 id="upload-title">Bring your own PDF</h2>
            <p>Upload a PDF chapter to turn it into a three-minute lesson.</p>
          </div>
          <p className="upload-status">Coming in the next milestone</p>
        </section>
      </main>
    </>
  );
}
