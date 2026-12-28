import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { DuelRoom } from "@/components/learning/duel-room";
import { ButtonLink } from "@/components/ui/button";
import { getLearningAccess } from "@/lib/supabase/profiles";

export default async function ChallengePage({params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  if(!z.uuid().safeParse(id).success) notFound();
  const access=await getLearningAccess();
  if(access.status==="onboarding") redirect("/onboarding");
  return <main className="shell lesson-page" id="main-content"><h1>Friend duel</h1>
    <p>Play asynchronously. Each player can take the quiz at a different time.</p>
    {access.status==="authenticated" && !access.anonymous ? <DuelRoom id={id}/> :
      <><p>Sign in to a completed player account, then reopen this invitation.</p><ButtonLink href="/auth/login">Sign in</ButtonLink></>}
  </main>;
}
