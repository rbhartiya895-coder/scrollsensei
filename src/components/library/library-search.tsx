"use client";

import { BookOpen, ChevronRight, Search } from "lucide-react";
import { useEffect, useId, useState, type FormEvent } from "react";
import { useLanguage, useText } from "@/components/i18n/language-provider";
import { SenseiCompanion } from "@/components/sensei/sensei-companion";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { LibrarySearchError, LibrarySearchRequest, LibrarySearchResponse } from "@/lib/library/search-contracts";

type ErrorCode = LibrarySearchError["code"];
type Outcome = { ok: true; body: LibrarySearchResponse } | { ok: false; code: ErrorCode };
export type SearchLibrary = (input: LibrarySearchRequest) => Promise<Outcome>;

/** The server allows one search per player every 30 seconds. */
const cooldownSeconds = 30;
const minLength = 3;
/** These answers come back before a search is reserved, so the reader may try again at once. */
const unreserved: ErrorCode[] = ["origin", "signed_out", "onboarding_required", "invalid_request", "paused", "daily_limit"];
/** Searching again cannot help in this visit. */
const finished: ErrorCode[] = ["signed_out", "onboarding_required", "paused", "daily_limit"];

const searchLibrary: SearchLibrary = async (input) => {
  const response = await fetch("/api/library/search", {
    method: "POST", cache: "no-store", headers: { "content-type": "application/json" },
    body: JSON.stringify(input), signal: AbortSignal.timeout(35_000),
  });
  const body = await response.json().catch(() => null);
  if (response.ok && Array.isArray(body?.matches)) return { ok: true, body };
  return { ok: false, code: body?.code ?? "unavailable" };
};

/** Counts down alone, so the form and results stay still. */
function Cooldown({ label, onReady }: { label: (seconds: number) => string; onReady: () => void }) {
  const [left, setLeft] = useState(cooldownSeconds);
  useEffect(() => {
    const until = Date.now() + cooldownSeconds * 1_000;
    const timer = window.setInterval(() => {
      const next = Math.ceil((until - Date.now()) / 1_000);
      if (next <= 0) { window.clearInterval(timer); onReady(); } else setLeft(next);
    }, 250);
    return () => window.clearInterval(timer);
  }, [onReady]);
  return <>{label(left)}</>;
}

/** Search by meaning across saved lessons. Every search is paid for, so it only runs when the reader submits. */
export function LibrarySearch({ request = searchLibrary }: { request?: SearchLibrary }) {
  const { language } = useLanguage();
  const text = useText().librarySearch;
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [outcome, setOutcome] = useState<(Outcome & { query: string }) | null>(null);
  const [ready] = useState(() => () => setWaiting(false));
  const id = useId();
  const trimmed = query.trim();
  const failure = outcome && !outcome.ok ? outcome.code : null;
  const closed = failure !== null && finished.includes(failure);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || waiting || closed || trimmed.length < minLength) return;
    setPending(true);
    setOutcome(null);
    const result = await request({ query: trimmed }).catch((): Outcome => ({ ok: false, code: "unavailable" }));
    setOutcome({ ...result, query: trimmed });
    setPending(false);
    setWaiting(result.ok ? result.body.searched > 0 : !unreserved.includes(result.code));
  }

  return <Card as="section" className="library-search" aria-labelledby={`${id}-title`} lang={language}>
    <h2 id={`${id}-title`}>{text.title}</h2>
    <form role="search" onSubmit={(event) => void submit(event)}>
      <label htmlFor={id}>{text.label}</label>
      <div className="library-search-row">
        <input id={id} type="search" value={query} maxLength={240} placeholder={text.placeholder} autoComplete="off" enterKeyHint="search"
          disabled={closed} aria-describedby={`${id}-note`} onChange={(event) => setQuery(event.target.value)} />
        <Button type="submit" disabled={pending || waiting || closed || trimmed.length < minLength}>
          <Search size={19} aria-hidden="true" /> {pending ? text.searching : waiting ? <Cooldown label={text.wait} onReady={ready} /> : text.search}
        </Button>
      </div>
      <p id={`${id}-note`} className="library-search-note">{text.disclosure}</p>
    </form>
    <div role="status" aria-busy={pending}>
      {pending && <>
        <SenseiCompanion mood="think" line={text.thinking} />
        <span className="sr-only">{text.searching}</span>
      </>}
      {outcome?.ok && (outcome.body.matches.length === 0 ? <p>{text.empty}</p> : <>
        <p>{text.closest(outcome.query)}</p>
        <p className="library-search-note">{outcome.body.scopeLimited ? text.limited(outcome.body.searched) : text.searched(outcome.body.searched)}</p>
      </>)}
      {failure && <p>{text.errors[failure] ?? text.errors.unavailable}</p>}
    </div>
    {outcome?.ok && outcome.body.matches.length > 0 && <ol className="library-matches">
      {outcome.body.matches.map((match) => <li key={match.lessonId}>
        <ButtonLink variant="quiet" className="library-match" href={`/lessons/${match.lessonId}`}>
          <BookOpen size={22} aria-hidden="true" />
          <span><strong>{match.title}</strong><span>{match.topic}</span></span>
          <ChevronRight size={20} aria-hidden="true" />
        </ButtonLink>
      </li>)}
    </ol>}
    {failure === "signed_out" && <ButtonLink href="/auth/login">{text.signIn}</ButtonLink>}
    {failure === "onboarding_required" && <ButtonLink href="/onboarding">{text.finishProfile}</ButtonLink>}
  </Card>;
}
