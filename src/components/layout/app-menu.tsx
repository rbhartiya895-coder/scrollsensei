"use client";

import { BookOpen, CircleUserRound, Compass, FileUp, House, LibraryBig, Menu, Palette, Share2, Swords, X, Zap } from "lucide-react";
import { usePathname } from "next/navigation";
import { useRef, type CSSProperties, type MouseEvent } from "react";
import { RankCrest } from "@/components/gamification/rank-crest";
import { useLanguage, useText } from "@/components/i18n/language-provider";
import { PlayerAvatar } from "@/components/profile/avatar";
import { LogoutButton } from "@/components/profile/logout-button";
import { useProfile } from "@/components/profile/profile-provider";
import { Button, ButtonLink } from "@/components/ui/button";
import { getRankProgress } from "@/config/rank-progress";
import { interfaceLanguages } from "@/config/ui-text";

/** Every place in the app, behind the three-line button. A native dialog keeps focus inside and closes with Escape. */
export function AppMenu({ canMake }: { canMake: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  const { language, setLanguage } = useLanguage();
  const all = useText();
  const text = all.nav;
  const { state } = useProfile();
  const player = state.status === "ready" ? state : null;
  const account = player && !player.anonymous;
  const { currentRank } = getRankProgress(player?.profile.elo ?? 0);
  const close = () => dialog.current?.close();

  const places = [
    { label: text.home, icon: House, href: "/", tone: "#fb923c", current: pathname === "/" },
    { label: text.library, icon: LibraryBig, href: "/library", tone: "#22d3ee", current: /^\/(library|lessons)(\/|$)/.test(pathname) },
    { label: text.sample, icon: BookOpen, href: "/demo", tone: "#4ade80", current: pathname === "/demo" },
    { label: all.home.blitz[0], icon: Zap, href: player ? "/library" : "/demo/blitz", tone: "#facc15" },
    { label: all.home.duel[0], icon: Swords, href: account ? "/library" : player ? "/auth/upgrade" : "/auth/login", tone: "#a78bfa", current: pathname.startsWith("/challenges") },
    { label: text.profile, icon: CircleUserRound, href: "/profile", tone: "#fb7185", current: pathname === "/profile" },
    { label: text.themes, icon: Palette, href: "/profile?open=themes", tone: "#f472b6" },
    { label: text.flex, icon: Share2, href: "/profile#flex-title", tone: "#60a5fa" },
  ];

  return <>
    <Button variant="quiet" className="menu-open" aria-label={text.open} aria-haspopup="dialog" data-tour="menu" onClick={() => dialog.current?.showModal()}>
      <Menu size={26} strokeWidth={2.6} aria-hidden="true" />
    </Button>
    <dialog ref={dialog} className="app-menu" aria-label={text.label} lang={language}
      onClick={(event: MouseEvent<HTMLDialogElement>) => {
        // The dimmed page is the dialog itself. Links close the menu as they leave.
        if (event.target === event.currentTarget || (event.target as Element).closest("a")) close();
      }}>
      <div className="menu-sheet">
        <div className="menu-top" style={{ "--rank-color": currentRank.color } as CSSProperties}>
          {player?.profile.avatar ? <PlayerAvatar avatar={player.profile.avatar} size={48} /> : <RankCrest rank={currentRank.rank} size={44} />}
          <p><strong>{player?.profile.nickname ?? text.visitor}</strong>
            <span>{player ? all.header.rank(currentRank.rank, player.profile.elo) : all.home.guestPass}</span></p>
          <Button variant="quiet" className="dialog-close" aria-label={text.close} onClick={close}><X size={24} aria-hidden="true" /></Button>
        </div>
        <nav aria-label={text.label}>
          {canMake && <ButtonLink href="/#make-lesson" className="cta menu-make"><FileUp size={22} aria-hidden="true" /> {text.make}</ButtonLink>}
          <ul className="menu-places">
            {places.map(({ label, icon: Icon, href, tone, current }, index) => <li key={label} style={{ "--order": index, "--tone": tone } as CSSProperties}>
              <ButtonLink variant="quiet" href={href} aria-current={current ? "page" : undefined}>
                <span className="menu-icon"><Icon size={24} aria-hidden="true" /></span>{label}
              </ButtonLink>
            </li>)}
          </ul>
          <ButtonLink variant="quiet" href="/?tour=1" className="menu-tour"><Compass size={20} aria-hidden="true" /> {text.tour}</ButtonLink>
        </nav>
        <div className="menu-bottom">
          <button type="button" className="language-toggle" aria-label={all.header.language} onClick={() => setLanguage(language === "en" ? "hi" : "en")}>
            <span aria-hidden="true">{interfaceLanguages.map((code) => <i key={code} data-on={language === code}>{code === "en" ? "English" : "हिन्दी"}</i>)}</span>
          </button>
          {account ? <LogoutButton label={text.signOut} pendingLabel={text.signingOut} /> :
            <ButtonLink variant="quiet" href={player ? "/auth/upgrade" : "/auth/login"}>{player ? all.home.keepProgress : text.signIn}</ButtonLink>}
        </div>
      </div>
    </dialog>
  </>;
}
