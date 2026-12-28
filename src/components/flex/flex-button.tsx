"use client";

import { Share2 } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import { useText } from "@/components/i18n/language-provider";
import { Button } from "@/components/ui/button";
import type { FlexCardData } from "@/lib/flex/card";

// The card artwork and canvas code load only when someone opens a card.
const FlexCardModal = dynamic(() => import("./flex-card-modal").then((module) => module.FlexCardModal), { ssr: false });

export function FlexButton({ card, className, label }: { card: FlexCardData; className?: string; label?: string }) {
  const text = useText().flex;
  const [open, setOpen] = useState(false);
  return <>
    <Button className={className} aria-haspopup="dialog" onClick={() => setOpen(true)}><Share2 size={18} aria-hidden="true" /> {label ?? text.open}</Button>
    {open && <FlexCardModal card={card} onClose={() => setOpen(false)} />}
  </>;
}
