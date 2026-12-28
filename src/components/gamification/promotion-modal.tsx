"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { FlexButton } from "@/components/flex/flex-button";
import { useLanguage, useText } from "@/components/i18n/language-provider";
import { Burst } from "@/components/motion/burst";
import { FoxForm } from "@/components/sensei/fox-form";
import { useTheme } from "@/components/theme/theme-provider";
import { Button } from "@/components/ui/button";
import { foxForm } from "@/config/mascot";
import { getRankProgress } from "@/config/rank-progress";
import { isThemeUnlocked, themes } from "@/config/themes";
import { RankCrest } from "./rank-crest";

/** Long enough for the evolution keyframes in motion.css. */
const evolutionTime = 2400;

/** Opens once, over the whole screen, when a reward carries the player into a new rank. */
export function PromotionModal({ previousElo, totalElo }: { previousElo: number; totalElo: number }) {
  const { language } = useLanguage();
  const text = useText().promotion;
  const { playerRank, selectTheme, previewTheme } = useTheme();
  const dialog = useRef<HTMLDialogElement>(null);
  const actions = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [evolving, setEvolving] = useState(true);
  const [message, setMessage] = useState("");
  const [equipping, setEquipping] = useState(false);
  const { currentRank: before } = getRankProgress(previousElo);
  const { currentRank: rank } = getRankProgress(totalElo);
  // Skipping a rank can unlock more than one theme. Offer the newest.
  const theme = themes.filter(({ id }) => isThemeUnlocked(id, rank.rank) && !isThemeUnlocked(id, before.rank)).at(-1);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setEvolving(false), still ? 0 : evolutionTime);
    return () => { window.clearTimeout(timer); element?.close(); };
  }, []);

  useEffect(() => {
    if (!evolving) actions.current?.querySelector("button")?.focus({ preventScroll: true });
  }, [evolving]);

  async function equip() {
    if (!theme) return;
    if (!isThemeUnlocked(theme.id, playerRank)) {
      previewTheme(theme.id);
      setMessage(text.preview);
      return;
    }
    setEquipping(true);
    const failure = await selectTheme(theme.id);
    setEquipping(false);
    setMessage(failure ?? text.equipped);
  }

  return <dialog ref={dialog} className="promotion" data-stage={evolving ? "evolving" : "done"} onClick={() => setEvolving(false)} aria-labelledby={titleId} lang={language} style={{ "--rank-color": rank.color } as CSSProperties}>
    <div className="promotion-inner">
      <p className="alert-badge">{evolving ? text.evolving : text.alert}</p>
      <div className="evolution">
        <span className="crest-ring" aria-hidden="true" />
        <FoxForm rank={before.rank} layer="old" />
        <FoxForm rank={before.rank} layer="old-light" />
        <FoxForm rank={rank.rank} layer="new-light" />
        <FoxForm rank={rank.rank} layer="new" />
        <span className="evolution-flash" aria-hidden="true" />
        <span className="promotion-crest"><RankCrest rank={rank.rank} size={110} /></span>
        {!evolving && <Burst pieces={24} spread={14} />}
      </div>
      <div className="hud-box">
        <h2 id={titleId}>{text.title}</h2>
        <p className="evolved-into">{text.evolved(foxForm(rank.rank).name)}</p>
        <p className="promotion-rank">{rank.rank}-Rank <span>{rank.title}</span></p>
        <p>{totalElo} Elo</p>
        {theme && <p className="promotion-unlock">{text.unlocked} <strong>{theme.name}</strong></p>}
      </div>
      <div className="promotion-actions" ref={actions}>
        <FlexButton className="cta" card={{ kind: "rank", rank: rank.rank, title: rank.title, elo: totalElo, promoted: true, theme: theme?.name }} />
        {theme && <Button disabled={equipping} onClick={() => void equip()}>{text.equip(theme.name)}</Button>}
        <Button variant="quiet" onClick={() => dialog.current?.close()}>{text.close}</Button>
      </div>
      <p role="status">{message}</p>
    </div>
  </dialog>;
}
