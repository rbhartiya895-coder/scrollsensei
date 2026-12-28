import { FileText, LibraryBig } from "lucide-react";
import { redirect } from "next/navigation";
import { LibrarySearch } from "@/components/library/library-search";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { librarySearchEnabled, liveAiEnabled } from "@/lib/deployment";
import { readLibrary } from "@/lib/library";
import { getLearningAccess } from "@/lib/supabase/profiles";

export const metadata = { title: "My library | ScrollSensei" };

const bookStatus = {
  submitting: "Processing",
  processing: "Processing",
  completed: "Extracted",
  failed: "Extraction failed",
} as const;

export default async function LibraryPage() {
  const access = await getLearningAccess();
  if (access.status === "onboarding") redirect("/onboarding");
  if (access.status === "guest") redirect("/profile");
  const library = access.status === "authenticated" ? await readLibrary(access.userId).catch(() => null) : null;

  return <main id="main-content" className="shell lesson-page personal-library" tabIndex={-1}>
    <header className="library-heading">
      <LibraryBig size={30} aria-hidden="true" />
      <h1>My library</h1>
    </header>
    <div className="library-actions">
      {liveAiEnabled() && <ButtonLink href="/#upload-title" variant="quiet">Open PDF workspace</ButtonLink>}
      <ButtonLink href="/demo" variant="quiet">Try the demo lesson</ButtonLink>
    </div>
    {!library ? <p role="alert">Your library could not be loaded. Try refreshing the page.</p> : <>
      {librarySearchEnabled() && library.lessons.length > 0 && <LibrarySearch />}
      <section aria-labelledby="library-lessons">
        <h2 id="library-lessons">Saved lessons</h2>
        {library.lessons.length === 0 ? <p>Generated lessons will appear here.</p> : <ul className="lesson-cards">
          {library.lessons.map((lesson) => {
            const complete = Boolean(lesson.read_at) && lesson.answered === 5;
            return <li key={lesson.id}>
              <Card as="article" className="lesson-card">
                <p>{lesson.topic}</p>
                <h3>{lesson.title}</h3>
                <p>{complete ? "Completed" : lesson.read_at || lesson.answered ? "In progress" : "Ready to start"}
                  {" · "}{lesson.read_at ? "Reading complete" : "Reading incomplete"}</p>
                <Progress value={lesson.answered} max={5} label={`${lesson.title} practice questions answered`} />
                <p>{lesson.answered} of 5 questions answered</p>
                <ButtonLink href={`/lessons/${lesson.id}`} variant="quiet">
                  {complete ? "Review lesson" : "Resume lesson"}<span className="lesson-link-label"> {lesson.title}</span>
                </ButtonLink>
              </Card>
            </li>;
          })}
        </ul>}
      </section>
      <section aria-labelledby="library-books">
        <h2 id="library-books">Saved PDFs</h2>
        {library.books.length === 0 ? <p>Uploaded PDF chapters will appear here.</p> : <ul className="lesson-cards">
          {library.books.map((book) => {
            const linked = library.lessons.find((lesson) => lesson.document_job_id === book.id);
            const title = book.original_name || linked?.title || "PDF chapter";
            return <li key={book.id}>
              <Card as="article" className="lesson-card">
                <FileText size={23} aria-hidden="true" />
                <h3>{title}</h3>
                <p>{bookStatus[book.status]}{book.pages ? ` · ${book.pages} ${book.pages === 1 ? "page" : "pages"}` : ""}</p>
                <div className="library-actions">
                  <ButtonLink href={`/library/${book.id}`} variant="quiet">Open PDF record<span className="lesson-link-label"> {title}</span></ButtonLink>
                  {linked && <ButtonLink href={`/lessons/${linked.id}`}>Resume linked lesson</ButtonLink>}
                </div>
              </Card>
            </li>;
          })}
        </ul>}
      </section>
    </>}
  </main>;
}
