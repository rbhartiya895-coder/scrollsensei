"use client";

import { Download, Share2, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useLanguage, useText } from "@/components/i18n/language-provider";
import { useProfile } from "@/components/profile/profile-provider";
import { Button } from "@/components/ui/button";
import { getRankProgress } from "@/config/rank-progress";
import type { FlexCardData } from "@/lib/flex/card";
import { drawFlexCard } from "@/lib/flex/draw-card";

export function FlexCardModal({ card, onClose }: { card: FlexCardData; onClose: () => void }) {
  const { language } = useLanguage();
  const text = useText().flex;
  const { state } = useProfile();
  const nickname = state.status === "ready" ? state.profile.nickname : null;
  const playerRank = getRankProgress(state.status === "ready" ? state.profile.elo : 0).currentRank.rank;
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [image, setImage] = useState<{ file: File; url: string } | null>(null);
  const [message, setMessage] = useState("");
  // The card never changes while the modal is open, so draw what it opened with.
  const [subject] = useState({ card, nickname, playerRank });

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    let url = "";
    let active = true;
    drawFlexCard(subject.card, subject.nickname, subject.playerRank).then((blob) => {
      if (!active) return;
      const file = new File([blob], `scrollsensei-${subject.card.kind}.png`, { type: "image/png" });
      url = URL.createObjectURL(file);
      setImage({ file, url });
    }).catch(() => { if (active) setMessage(text.failed); });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [subject, text.failed]);

  function download(note: string) {
    if (!image) return;
    const anchor = document.createElement("a");
    anchor.href = image.url;
    anchor.download = image.file.name;
    anchor.click();
    setMessage(note);
  }

  async function share() {
    if (!image) return;
    if (!navigator.canShare?.({ files: [image.file] })) {
      download(text.fallback);
      return;
    }
    try {
      await navigator.share({ files: [image.file], title: "ScrollSensei" });
      setMessage(text.shared);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") setMessage(text.cancelled);
      else download(text.fallback);
    }
  }

  return <dialog ref={dialog} className="flex-modal" aria-labelledby={titleId} lang={language}
    onClose={(event) => { if (event.target === event.currentTarget && !event.currentTarget.open) onClose(); }}>
    <div className="flex-modal-heading">
      <h2 id={titleId}>{text.title}</h2>
      <Button variant="quiet" className="dialog-close" aria-label={text.dismiss} onClick={() => dialog.current?.close()}><X size={21} aria-hidden="true" /></Button>
    </div>
    <div className="flex-preview" aria-busy={!image}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a local blob, already at its final size */}
      {image ? <img src={image.url} alt={text.title} width={1080} height={1920} /> : <p role="status">{message || text.preparing}</p>}
    </div>
    <div className="flex-actions">
      <Button className="cta" disabled={!image} onClick={() => void share()}><Share2 size={18} aria-hidden="true" /> {text.share}</Button>
      <Button disabled={!image} onClick={() => download(text.downloaded)}><Download size={18} aria-hidden="true" /> {text.download}</Button>
    </div>
    <p className="profile-help">{text.privacy}</p>
    <p role="status">{image && message}</p>
  </dialog>;
}
