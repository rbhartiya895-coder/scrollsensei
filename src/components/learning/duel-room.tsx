"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { playDuel, type DuelView } from "@/app/challenges/actions";
import { useRouter } from "next/navigation";
import { FlexCard } from "@/components/profile/flex-card";
import { Button } from "@/components/ui/button";

export function DuelRoom({id}:{id:string}) {
  const router = useRouter();
  const heading = useRef<HTMLHeadingElement>(null);
  const [view,setView]=useState<DuelView>();
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [seconds,setSeconds]=useState(0);
  const clock=useRef(0);
  const locked=useRef(false);
  const sync=useCallback(async (input:Parameters<typeof playDuel>[1])=>{
    if(locked.current) return;
    locked.current=true;
    setBusy(true);
    try {
      const result=await playDuel(id,input);
      if(!result.duel) {setMessage(result.error); return;}
      setMessage("");
      if(result.duel.deadline && result.duel.serverTime) {
        const left=Date.parse(result.duel.deadline)-Date.parse(result.duel.serverTime);
        clock.current=performance.now()+left;
        setSeconds(Math.max(0,Math.ceil(left/1000)));
      }
      setView(result.duel);
    } catch {setMessage("Could not sync. Check your connection and retry.");}
    finally {locked.current=false;setBusy(false);}
  },[id]);
  useEffect(()=>{ const timer=setTimeout(()=>void sync({action:"status"}),0); return ()=>clearTimeout(timer); },[sync]);
  useEffect(()=>{
    if(view?.state!=="active") return;
    const timer=setInterval(()=>{
      const left=Math.max(0,Math.ceil((clock.current-performance.now())/1000));
      setSeconds(left);
      if(!left && !message) void sync({action:"status"});
    },500);
    return ()=>clearInterval(timer);
  },[view?.state,sync,message]);
  const status=view?.state;
  useEffect(() => {
    if(status === "completed") router.refresh();
    heading.current?.focus();
  }, [status, view?.position, router]);
  return <section className="lesson-question duel-room" aria-busy={busy} data-phase={status}>
    {view?.host && <div className="duel-introduction"><strong>{view.host}</strong><span>VS</span><strong>{view.opponent || "Awaiting friend"}</strong></div>}
    {!view && !message && <p role="status">Opening your invitation…</p>}
    {status==="invitation" && <><h2 ref={heading} tabIndex={-1}>You’re invited</h2><p>Accept to reserve one attempt at the shared quiz. Start your timer separately.</p>
      <Button disabled={busy} onClick={()=>void sync({action:"accept"})}>Accept invitation</Button></>}
    {status==="waiting" && <><h2 ref={heading} tabIndex={-1}>Waiting for a friend</h2><label>Invitation link
      <input readOnly value={window.location.href} onFocus={e=>e.currentTarget.select()}/></label>
      <Button onClick={async()=>{try {await navigator.clipboard.writeText(window.location.href);setMessage("Invitation link copied.");}catch{setMessage("Select and copy the invitation link above.");}}}>Copy invitation</Button></>}
    {status==="accepted" && <><h2 ref={heading} tabIndex={-1}>Challenge accepted</h2><p>Your opponent is {view?.opponent}. Your timer begins when you start.</p>
      <Button disabled={busy} onClick={()=>void sync({action:"start"})}>Start my 60 seconds</Button></>}
    {status==="active" && <><p role="timer">{seconds}s left</p><h2 ref={heading} tabIndex={-1}>Question {(view?.position??0)+1} of 5</h2>
      <p>{view?.prompt}</p>{view?.options?.map((text,index)=><Button key={index} disabled={busy || !seconds}
        onClick={()=>void sync({action:"answer",position:view!.position!,choice:index})}>{text}</Button>)}</>}
    {status==="submitted" && <h2 ref={heading} tabIndex={-1}>Your round is complete. Waiting for the other result.</h2>}
    {status==="completed" && <><h2 ref={heading} tabIndex={-1}>{view?.score===view?.otherScore?"Duel tied":view!.score!>view!.otherScore!?"You won":"Duel complete"}</h2>
      <p>Your score {view?.score}/5 · Opponent {view?.otherScore}/5</p><p>+{view?.award} Elo</p><FlexCard result={`Duel · ${view?.score}/5 · +${view?.award} Elo`}/></>}
    {status==="expired" && <h2 ref={heading} tabIndex={-1}>Invitation expired</h2>}
    {status!=="completed" && status!=="expired" && <Button variant="quiet" disabled={busy} onClick={()=>void sync({action:"status"})}>Refresh challenge</Button>}
    {message && <p role="status">{message}</p>}
  </section>;
}
