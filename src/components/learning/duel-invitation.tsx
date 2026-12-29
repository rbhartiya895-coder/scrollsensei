"use client";

import { useState } from "react";
import { inviteFriend } from "@/app/challenges/actions";
import { Button, ButtonLink } from "@/components/ui/button";

export function DuelInvitation({lessonId}:{lessonId:string}) {
  const [confirmed,setConfirmed]=useState(false);
  const [pending,setPending]=useState(false);
  const [id,setId]=useState("");
  const [error,setError]=useState("");
  async function create() {
    setPending(true);
    try {
      const result=await inviteFriend(lessonId,confirmed);
      if(result.id) setId(result.id);
      else setError(result.error ?? "Could not create invitation.");
    } catch {setError("Connection lost. Retry to recover the invitation.");}
    finally {setPending(false);}
  }
  return <section className="lesson-question"><h2>Challenge a friend</h2>
    <p>Play the same five questions at different times. Each player gets 60 seconds, and a win earns 60 Elo. It only works for a chapter you haven’t practised or played. Creating an invitation reserves this chapter for the duel.</p>
    {id ? <ButtonLink href={`/challenges/${id}`}>Open invitation</ButtonLink> : <>
      <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I agree to share this chapter’s five question prompts and answer options with a friend.</label>
      <Button disabled={!confirmed || pending} onClick={create}>Create invitation</Button>
    </>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
