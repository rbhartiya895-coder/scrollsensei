"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { playDuel, type DuelView } from "@/app/challenges/actions";
import { FlexButton } from "@/components/flex/flex-button";
import { PromotionModal } from "@/components/gamification/promotion-modal";
import { RankCrest } from "@/components/gamification/rank-crest";
import { RankProgress } from "@/components/gamification/rank-progress";
import { useLanguage, useText } from "@/components/i18n/language-provider";
import { Burst } from "@/components/motion/burst";
import { CountUp } from "@/components/motion/count-up";
import { useProfile } from "@/components/profile/profile-provider";
import { SenseiCompanion } from "@/components/sensei/sensei-companion";
import { Button, ButtonLink } from "@/components/ui/button";
import { getRankProgress } from "@/config/rank-progress";
import { AnswerButton, QuizClock, ResultDots, startClock, type RoundClock } from "./quiz-parts";

const rounds = 5;

/** One side of the VS header. `pace` replays the rival's answer times against the player's own clock. */
function Fighter({ name, elo, done, pace, elapsed, side }: {
  name: string; elo?: number; done?: number; pace?: number[]; elapsed?: number; side: "me" | "rival";
}) {
  const text = useText().duel;
  const rank = elo === undefined ? null : getRankProgress(elo).currentRank;
  return <div className="fighter" data-side={side}>
    {rank && <RankCrest rank={rank.rank} size={40} />}
    <div><strong>{name}</strong>{rank && <span>{text.rank(rank.rank)}</span>}</div>
    {(done !== undefined || pace) && <div className="pace" aria-hidden="true">
      {Array.from({ length: rounds }, (_, index) => <i key={index} data-on={done !== undefined && index < done}>
        {pace?.[index] !== undefined && <b key={elapsed} className="pace-ghost" style={{ animationDelay: `${Math.round(pace[index] * 1000 - (elapsed ?? 0))}ms` } as CSSProperties} />}
      </i>)}
    </div>}
  </div>;
}

export function DuelRoom({ id, play = playDuel, onRematch }: { id: string; play?: typeof playDuel; onRematch?: () => void }) {
  const router = useRouter();
  const { language } = useLanguage();
  const { duel: text, quiz, sensei } = useText();
  const { state: player } = useProfile();
  const profileElo = player.status === "ready" ? player.profile.elo : undefined;
  const heading = useRef<HTMLHeadingElement>(null);
  const [view, setView] = useState<DuelView>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [clock, setClock] = useState<RoundClock>({ end: 0, left: 0 });
  const [urgent, setUrgent] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [played, setPlayed] = useState(false);
  const [eloBefore, setEloBefore] = useState<number>();
  const [settled, setSettled] = useState(false);
  const settle = useCallback(() => setSettled(true), []);
  const locked = useRef(false);
  const latestElo = useRef(profileElo);

  useEffect(() => { latestElo.current = profileElo; }, [profileElo]);

  const sync = useCallback(async (input: Parameters<typeof playDuel>[1]) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    try {
      const result = await play(id, input);
      if (!result.duel) { setMessage(result.error); return; }
      setMessage("");
      const { duel } = result;
      if (duel.deadline && duel.serverTime) setClock(startClock(duel.deadline, duel.serverTime));
      if (duel.state === "active" || duel.state === "submitted") {
        setPlayed(true);
        // The profile still holds the Elo from before the award, so the bar can move from it.
        setEloBefore(latestElo.current);
      }
      setView(duel);
    } catch {
      setMessage(text.failed);
    } finally {
      locked.current = false;
      setBusy(false);
      setPicked(null);
    }
  }, [id, play, text]);

  const first = useRef(sync);
  useEffect(() => {
    const timer = setTimeout(() => void first.current({ action: "status" }), 0);
    return () => clearTimeout(timer);
  }, []);

  const status = view?.state;
  const position = view?.position ?? 0;
  useEffect(() => {
    if (status === "completed") router.refresh();
    heading.current?.focus({ preventScroll: status === "active" });
  }, [status, position, router]);

  // The server names the other player `opponent` for both sides, so `guest` or the profile names an invited player.
  const me = view?.isHost ? view.host : view?.guest ?? (player.status === "ready" ? player.profile.nickname : null);
  const rival = view?.opponent;
  const myElo = view && (view.isHost ? view.hostElo : view.opponentElo);
  const rivalElo = view && (view.isHost ? view.opponentElo : view.hostElo);
  const done = status === "active" ? position + (picked === null ? 0 : 1) : status === "submitted" ? rounds : undefined;
  const score = view?.score ?? 0;
  const otherScore = view?.otherScore ?? 0;
  const award = view?.award ?? 0;
  const won = status === "completed" && score > otherScore;
  const previousElo = view?.previousElo ?? eloBefore;
  const totalElo = view?.totalElo ?? (previousElo ?? 0) + award;
  // Older duels kept only the Elo from acceptance, which cannot prove a promotion.
  const estimated = view?.eloHistory === "acceptance";
  const promoted = previousElo !== undefined && !estimated && getRankProgress(previousElo).currentRank.rank !== getRankProgress(totalElo).currentRank.rank;

  return <section className="panel lesson-question duel-room" aria-busy={busy} data-phase={status} lang={language}>
    {view && <div className="duel-introduction">
      <Fighter side="me" name={me || text.you} elo={myElo} done={done} />
      <span className="versus" aria-hidden="true">VS</span>
      <Fighter side="rival" name={rival || text.awaiting} elo={rivalElo}
        pace={status === "active" ? view.otherPace : undefined} elapsed={60_000 - clock.left} />
    </div>}
    {!view && !message && <p role="status">{text.opening}</p>}
    {status === "invitation" && <>
      <h2 ref={heading} tabIndex={-1}>{text.invited}</h2><p>{text.invitedText}</p>
      <Button className="cta" disabled={busy} onClick={() => void sync({ action: "accept" })}>{text.accept}</Button>
    </>}
    {status === "waiting" && <>
      <h2 ref={heading} tabIndex={-1}>{text.waiting}</h2>
      <label className="invite-link">{text.link}<input readOnly value={window.location.href} onFocus={(event) => event.currentTarget.select()} /></label>
      <Button onClick={async () => {
        try { await navigator.clipboard.writeText(window.location.href); setMessage(text.copied); } catch { setMessage(text.copyFailed); }
      }}>{text.copy}</Button>
    </>}
    {status === "accepted" && <>
      <h2 ref={heading} tabIndex={-1}>{text.accepted}</h2>
      <p>{text.opponent(rival || text.awaiting)}</p>
      <Button className="cta" disabled={busy} onClick={() => void sync({ action: "start" })}>{text.start}</Button>
    </>}
    {status === "active" && <div className="quiz-card blitz-board" data-urgent={urgent}>
      <QuizClock clock={clock} paused={busy} done={position} onUrgent={() => setUrgent(true)}
        onExpire={() => { if (!message) void sync({ action: "status" }); }} />
      <h2 ref={heading} tabIndex={-1} className="section-label">{quiz.question(position + 1)}</h2>
      <div key={position} className="blitz-round">
        <p className="duel-prompt" id="duel-prompt">{view?.prompt}</p>
        {view?.options?.map((option, index) => <AnswerButton key={index} index={index} disabled={busy} aria-describedby="duel-prompt"
          result={picked === index ? "locked" : undefined}
          onClick={() => { if (locked.current) return; setPicked(index); void sync({ action: "answer", position, choice: index }); }}>{option}</AnswerButton>)}
      </div>
    </div>}
    {status === "submitted" && <>
      <h2 ref={heading} tabIndex={-1}>{text.submitted}</h2>
      <SenseiCompanion mood="think" line={text.submittedLine} />
    </>}
    {status === "completed" && <div className="duel-result" data-won={won}>
      {played && won && <Burst pieces={18} spread={12} />}
      <h2 ref={heading} tabIndex={-1}>{score === otherScore ? text.tied : won ? text.won : text.lost}</h2>
      <p className="duel-score" aria-label={`${text.total}: ${score} / ${otherScore}`}>{score}<span> - </span>{otherScore}</p>
      {view?.rounds && <div className="duel-rounds">
        <p className="section-label">{text.rounds}</p>
        <div><strong>{me || text.you}</strong><ResultDots label={me || text.you} results={view.rounds.mine} /></div>
        <div><strong>{rival}</strong><ResultDots label={rival || ""} results={view.rounds.theirs} /></div>
      </div>}
      <p className="reward-total">+<CountUp value={award} from={played ? 0 : award} /> Elo</p>
      {previousElo !== undefined && <RankProgress previousElo={previousElo} totalElo={totalElo} play={played && award > 0} onSettled={settle} />}
      {estimated && <p className="profile-help">{text.acceptanceElo}</p>}
      <SenseiCompanion mood={won ? "hype" : "happy"} line={won ? text.wonLine : text.lostLine} />
      <div className="action-row">
        {won && <FlexButton card={{ kind: "duel", score, otherScore, elo: award, foxRank: previousElo === undefined || estimated ? undefined : getRankProgress(totalElo).currentRank.rank }} />}
        {onRematch ? <Button variant="quiet" onClick={onRematch}>{text.rematch}</Button> : <ButtonLink href="/library" variant="quiet">{text.rematch}</ButtonLink>}
      </div>
      {!onRematch && <p className="profile-help">{text.rematchHint}</p>}
      {played && promoted && settled && <PromotionModal previousElo={previousElo!} totalElo={totalElo} />}
    </div>}
    {status === "expired" && <h2 ref={heading} tabIndex={-1}>{text.expired}</h2>}
    {(status === "waiting" || status === "submitted" || message) && <Button variant="quiet" disabled={busy} onClick={() => void sync({ action: "status" })}>{text.refresh}</Button>}
    {message && <p role="status">{message}</p>}
    {urgent && status === "active" && <p className="sr-only" role="status">{sensei.urgent}</p>}
  </section>;
}
