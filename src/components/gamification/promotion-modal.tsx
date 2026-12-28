"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { FlexButton } from "@/components/flex/flex-button";
import { useLanguage, useText } from "@/components/i18n/language-provider";
import { Burst } from "@/components/motion/burst";
import { useTheme } from "@/components/theme/theme-provider";
import { Button } from "@/components/ui/button";
import { getRankProgress } from "@/config/rank-progress";
import { isThemeUnlocked, themes } from "@/config/themes";
import { RankCrest } from "./rank-crest";

/** Opens once, over the whole screen, when a reward carries the player into a new rank. */
export function PromotionModal({ previousElo, totalElo }: { previousElo: number; totalElo: number }) {
  const { language } = useLanguage();
  const text = useText().promotion;
  const { playerRank, selectTheme, previewTheme } = useTheme();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [message, setMessage] = useState("");
  const [equipping, setEquipping] = useState(false);
  const { currentRank: before } = getRankProgress(previousElo);
  const { currentRank: rank } = getRankProgress(totalElo);
  // Skipping a rank can unlock more than one theme. Offer the newest.
  const theme = themes.filter(({ id }) => isThemeUnlocked(id, rank.rank) && !isThemeUnlocked(id, before.rank)).at(-1);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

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

  return <dialog ref={dialog} className="promotion" aria-labelledby={titleId} lang={language} style={{ "--rank-color": rank.color } as CSSProperties}>
    <div className="promotion-inner">
      <p className="alert-badge">{text.alert}</p>
      <div className="promotion-crest">
        <span className="crest-ring" aria-hidden="true" />
        <RankCrest rank={rank.rank} size={260} />
        <Burst pieces={24} spread={14} />
      </div>
      <div className="hud-box">
        <h2 id={titleId}>{text.title}</h2>
        <p className="promotion-rank">{rank.rank}-Rank <span>{rank.title}</span></p>
        <p>{totalElo} Elo</p>
        {theme && <p className="promotion-unlock">{text.unlocked} <strong>{theme.name}</strong></p>}
      </div>
      <div className="promotion-actions">
        <FlexButton className="cta" card={{ kind: "rank", rank: rank.rank, title: rank.title, elo: totalElo, promoted: true, theme: theme?.name }} />
        {theme && <Button disabled={equipping} onClick={() => void equip()}>{text.equip(theme.name)}</Button>}
        <Button variant="quiet" onClick={() => dialog.current?.close()}>{text.close}</Button>
      </div>
      <p role="status">{message}</p>
    </div>
  </dialog>;
}
