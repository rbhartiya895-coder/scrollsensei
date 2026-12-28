import { DemoBlitz } from "@/components/learning/demo-blitz";
import { ButtonLink } from "@/components/ui/button";
import { localizedDemoLessons } from "@/lib/lessons/demo";

export const metadata = { title: "Demo Chapter Blitz | ScrollSensei" };

export default function DemoBlitzPage() {
  return <main id="main-content" className="shell lesson-page" tabIndex={-1}>
    <ButtonLink href="/demo" variant="quiet">Back to the demo lesson</ButtonLink>
    <DemoBlitz english={localizedDemoLessons.en.questions} hindi={localizedDemoLessons.hi.questions} />
  </main>;
}
