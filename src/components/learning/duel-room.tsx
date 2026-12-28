"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { playDuel, type DuelView } from "@/app/challenges/actions";
import { useRouter } from "next/navigation";
import { Burst } from "@/components/motion/burst";
import { CountUp } from "@/components/motion/count-up";
import { SenseiCompanion } from "@/components/sensei/sensei-companion";
import { FlexCard } from "@/components/profile/flex-card";
import { Button } from "@/components/ui/button";
import { AnswerButton, QuizTimer } from "./quiz-parts";

export function DuelRoom({id,play=playDuel}:{id:string; play?:typeof playDuel}) {
  const router = useRouter();
  const heading = useRef<HTMLHeadingElement>(null);
  const [view,setView]=useState<DuelView>();
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [seconds,setSeconds]=useState(0);
  const [picked,setPicked]=useState<number|null>(null);
  const [played,setPlayed]=useState(false);
  const clock=useRef(0);
  const locked=useRef(false);
  const sync=useCallback(async (input:Parameters<typeof playDuel>[1])=>{
    if(locked.current) return;
    locked.current=true;
    setBusy(true);
    try {
      const result=await play(id,input);
      if(!result.duel) {setMessage(result.error); return;}
      setMessage("");
      if(result.duel.deadline && result.duel.serverTime) {
        const left=Date.parse(result.duel.deadline)-Date.parse(result.duel.serverTime);
        clock.current=performance.now()+left;
        setSeconds(Math.max(0,Math.ceil(left/1000)));
      }
      if(result.duel.state==="active") setPlayed(true);
      setView(result.duel);
    } catch {setMessage("Could not sync. Check your connection and retry.");}
    finally {locked.current=false;setBusy(false);setPicked(null);}
  },[id,play]);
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
  const won=status==="completed" && view!.score!>view!.otherScore!;
  return <section className="lesson-question duel-room" aria-busy={busy} data-phase={status}>
    {view?.host && <div className="duel-introduction" data-paired={Boolean(view.opponent)}><strong>{view.host}</strong><span>VS</span><strong>{view.opponent || "Awaiting friend"}</strong></div>}
    {!view && !message && <p role="status">Opening your invitation…</p>}
    {status==="invitation" && <><h2 ref={heading} tabIndex={-1}>You’re invited</h2><p>Accept to reserve one attempt at the shared quiz. Start your timer separately.</p>
      <Button disabled={busy} onClick={()=>void sync({action:"accept"})}>Accept invitation</Button></>}
    {status==="waiting" && <><h2 ref={heading} tabIndex={-1}>Waiting for a friend</h2><label>Invitation link
      <input readOnly value={window.location.href} onFocus={e=>e.currentTarget.select()}/></label>
      <Button onClick={async()=>{try {await navigator.clipboard.writeText(window.location.href);setMessage("Invitation link copied.");}catch{setMessage("Select and copy the invitation link above.");}}}>Copy invitation</Button></>}
    {status==="accepted" && <><h2 ref={heading} tabIndex={-1}>Challenge accepted</h2><p>Your opponent is {view?.opponent}. Your timer begins when you start.</p>
      <Button disabled={busy} onClick={()=>void sync({action:"start"})}>Start my 60 seconds</Button></>}
    {status==="active" && <><QuizTimer seconds={seconds} done={view?.position??0}/><h2 ref={heading} tabIndex={-1}>Question {(view?.position??0)+1} of 5</h2>
      <div key={view?.position} className="blitz-round"><p className="duel-prompt">{view?.prompt}</p>
        {view?.options?.map((text,index)=><AnswerButton key={index} index={index} disabled={busy || !seconds} result={picked===index?"locked":undefined}
          onClick={()=>{setPicked(index);void sync({action:"answer",position:view!.position!,choice:index});}}>{text}</AnswerButton>)}</div></>}
    {status==="submitted" && <h2 ref={heading} tabIndex={-1}>Your round is complete. Waiting for the other result.</h2>}
    {status==="submitted" && <SenseiCompanion mood="think" line="Your answers are in."/>}
    {status==="completed" && <><h2 ref={heading} tabIndex={-1}>{view?.score===view?.otherScore?"Duel tied":view!.score!>view!.otherScore!?"You won":"Duel complete"}</h2>
      {played && won && <Burst pieces={36} spread={13}/>}
      <SenseiCompanion mood={won?"hype":"happy"} line={won?"Well read, well played.":"Good match."}/>
      <p>Your score {view?.score}/5 · Opponent {view?.otherScore}/5</p><p className="reward-total">+<CountUp value={view!.award??0} play={played}/> Elo</p><FlexCard result={`Duel · ${view?.score}/5 · +${view?.award} Elo`}/></>}
    {status==="expired" && <h2 ref={heading} tabIndex={-1}>Invitation expired</h2>}
    {status!=="completed" && status!=="expired" && <Button variant="quiet" disabled={busy} onClick={()=>void sync({action:"status"})}>Refresh challenge</Button>}
    {message && <p role="status">{message}</p>}
  </section>;
}
