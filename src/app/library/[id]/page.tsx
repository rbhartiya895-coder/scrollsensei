import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { documentStore } from "@/lib/documents/store";
import { getLearningAccess } from "@/lib/supabase/profiles";

export const metadata = { title: "Saved PDF | ScrollSensei" };

export default async function SavedPdfPage({ params }: { params: Promise<{ id: string }> }) {
  const access = await getLearningAccess();
  if (access.status === "onboarding") redirect("/onboarding");
  if (access.status === "guest") redirect("/profile");
  if (access.status !== "authenticated") {
    return <main id="main-content" className="shell lesson-page"><h1>Saved PDF</h1><p role="alert">Library access is temporarily unavailable.</p></main>;
  }
  const parsed = z.uuid().safeParse((await params).id);
  if (!parsed.success) notFound();
  const document = await documentStore(access.userId).find(parsed.data);
  if (!document) notFound();

  return <main id="main-content" className="shell lesson-page" tabIndex={-1}>
    <ButtonLink href="/library" variant="quiet" transitionTypes={["nav-back"]}>Back to my library</ButtonLink>
    <Card as="article" className="lesson-card">
      <h1>{document.original_name || "PDF chapter"}</h1>
      {document.original_saved && <a href={`/api/documents/${document.id}/file`}>Download original PDF</a>}
      {document.extracted_text ? <>
        <p>{document.pages} {document.pages === 1 ? "page" : "pages"} extracted</p>
        <details className="upload-result"><summary>Read extracted text</summary><pre>{document.extracted_text}</pre></details>
      </> : <p>{document.status === "failed" ? "Text extraction failed." : "Text extraction is still pending."}</p>}
    </Card>
  </main>;
}
