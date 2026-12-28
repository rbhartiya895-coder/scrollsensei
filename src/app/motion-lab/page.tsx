import { notFound } from "next/navigation";
import { demoLesson } from "@/lib/lessons/demo";
import { MotionLab } from "./motion-lab";

export const metadata = { title: "Motion lab | ScrollSensei" };

/** Local review page for states that need a signed-in player. Not served by production builds. */
export default function MotionLabPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <MotionLab questions={demoLesson.questions} takeaways={demoLesson.takeaways} />;
}
