"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useProfile } from "./profile-provider";
import { getRankProgress } from "@/config/rank-progress";

export function FlexCard({result}:{result?:string}) {
  const {state}=useProfile();
  const [message,setMessage]=useState("");
  if(state.status!=="ready") return null;
  const profile=state.profile;
  async function exportCard(share:boolean) {
    try {
      await document.fonts.ready;
      const canvas=document.createElement("canvas");
      canvas.width=1080;
      canvas.height=1080;
      const ctx=canvas.getContext("2d");
      if(!ctx) throw Error();
      ctx.fillStyle="#fff5d9";
      ctx.fillRect(0,0,1080,1080);
      ctx.fillStyle="#ff713e";
      ctx.fillRect(50,50,980,190);
      ctx.strokeStyle="#161616";
      ctx.lineWidth=10;
      ctx.strokeRect(50,50,980,980);
      ctx.fillStyle="#161616";
      ctx.font="bold 70px sans-serif";
      ctx.fillText("ScrollSensei",95,170);
      // The existing original fox artwork is served by the app itself.
      const mascot=new Image();
      mascot.src="/icon.png";
      await mascot.decode();
      ctx.drawImage(mascot,410,275,260,260);
      ctx.textAlign="center";
      ctx.font="bold 55px sans-serif";
      ctx.fillText(profile.nickname,540,635,880);
      ctx.font="bold 75px sans-serif";
      ctx.fillText(getRankProgress(profile.elo).currentRank.rank+"-Rank",540,740);
      ctx.font="38px sans-serif";
      ctx.fillText(result || profile.elo+" Elo · "+profile.longest_streak+" day best streak",540,830,890);
      ctx.font="28px sans-serif";
      ctx.fillText("Quit doomscrolling. Start leveling up.",540,960);
      const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error()),"image/png"));
      const file=new File([blob],"scrollsensei-flex.png",{type:"image/png"});
      if(share && navigator.canShare?.({files:[file]})) {
        await navigator.share({files:[file],title:"My ScrollSensei progress"});
        setMessage("Share completed.");
        return;
      }
      const url=URL.createObjectURL(blob);
      const anchor=document.createElement("a");
      anchor.href=url;
      anchor.download=file.name;
      anchor.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      setMessage("PNG downloaded.");
    } catch(error) {
      setMessage(error instanceof DOMException && error.name==="AbortError" ? "Sharing cancelled." : "Could not export the card. Try again.");
    }
  }
  return <section className="flex-card-controls" aria-label="Share your progress">
    <p>Your card includes your nickname, rank and saved results.</p>
    <Button onClick={()=>void exportCard(false)}>Download Flex Card</Button>
    <Button variant="quiet" onClick={()=>void exportCard(true)}>Share Flex Card</Button>
    <Button variant="quiet" onClick={async()=>{try {await navigator.clipboard.writeText("https://scrollsensei.vercel.app");setMessage("App link copied.");}catch{setMessage("Copy the app link https://scrollsensei.vercel.app");}}}>Copy app link</Button>
    <p role="status">{message}</p>
  </section>;
}
