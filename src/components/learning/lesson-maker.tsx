"use client";

import { BookOpenText, Check, ClipboardPaste, FileText, FileUp, Headphones, Lightbulb, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, type DragEvent, type FormEvent } from "react";
import { useLanguage, useText } from "@/components/i18n/language-provider";
import { Burst } from "@/components/motion/burst";
import { useProfile } from "@/components/profile/profile-provider";
import { SenseiCompanion } from "@/components/sensei/sensei-companion";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { documentLanguages, jobWindowMs, maxPdfBytes, pollIntervalMs, type DocumentJob, type DocumentLanguage } from "@/lib/documents/config";
import { lessonOutputs, maxSourceChars, minSourceChars, type LessonInput, type LessonLibrary, type LessonOutput, type LessonStatus } from "@/lib/lessons/contracts";
import { prepareSource, sourceParts, usableSource } from "@/lib/lessons/source";

export type WaitingPdf = { id: string; name: string | null };
type ReadPdf = WaitingPdf & { pages: number; parts: string[] };
type Phase = "ready" | "upload" | "read" | "write" | "done";
type Job = (signal: AbortSignal) => Promise<void>;
type Problem = { message: string; retry?: Job };

class ResponseError extends Error {
  constructor(message: string, readonly retryable: boolean) { super(message); }
}

async function request<T>(url: string, signal: AbortSignal, timeout: number, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.any([signal, AbortSignal.timeout(timeout)]) });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) throw new ResponseError(body?.message ?? "", response.status >= 500);
  return body;
}

function wait(delay: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const timer = window.setTimeout(() => { signal.removeEventListener("abort", stop); resolve(); }, delay);
    function stop() { window.clearTimeout(timer); reject(signal.reason); }
    signal.addEventListener("abort", stop, { once: true });
  });
}

/** Asks for the same status until it settles. Two lost answers in a row are forgiven, a refused one is not. */
async function follow<T extends { status: string }>(url: string, first: T, working: string, pause: (current: T) => number, windowMs: number, signal: AbortSignal) {
  const deadline = Date.now() + windowMs;
  let current = first;
  let failures = 0;
  while (current.status === working) {
    if (Date.now() >= deadline) throw new ResponseError("", true);
    await wait(pause(current) * (failures + 1), signal);
    try {
      current = await request<T>(url, signal, 55_000);
      failures = 0;
    } catch (error) {
      if (signal.aborted || (error instanceof ResponseError && !error.retryable) || ++failures >= 3) throw error;
    }
  }
  return current;
}

function Maker({ waiting }: { waiting: WaitingPdf | null }) {
  const text = useText().maker;
  // Jobs outlive a language switch, so they look up their words when they need them.
  const words = useRef(text);
  useEffect(() => { words.current = text; }, [text]);
  const router = useRouter();
  const { state } = useProfile();
  const preferred = state.status === "ready" ? state.profile.preferred_language : "en";
  const [from, setFrom] = useState<"pdf" | "text">("pdf");
  const [file, setFile] = useState<File | null>(null);
  const [pdf, setPdf] = useState<ReadPdf | null>(null);
  const [part, setPart] = useState(1);
  const [pdfLanguage, setPdfLanguage] = useState<DocumentLanguage>("en-IN");
  const [output, setOutput] = useState<LessonOutput>(lessonOutputs.find((code) => code === preferred) ?? "en");
  const [phase, setPhase] = useState<Phase>(waiting ? "read" : "ready");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [lessonId, setLessonId] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const active = useRef<AbortController | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const status = useRef<HTMLDivElement>(null);
  const id = useId();
  const busy = phase === "upload" || phase === "read" || phase === "write";

  /** Runs one job at a time and turns every failure into a message, with a retry when the connection was the cause. */
  const run = useCallback(async (job: Job) => {
    // Only the check for unfinished work can still be running here. What the player asks for wins.
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setProblem(null);
    try {
      await job(controller.signal);
    } catch (error) {
      if (controller.signal.aborted) return;
      setPhase("ready");
      const lost = !(error instanceof ResponseError) || error.retryable;
      setProblem({ message: (error instanceof ResponseError && error.message) || words.current.lost, retry: lost ? job : undefined });
    } finally {
      if (active.current === controller) active.current = null;
    }
  }, []);

  const read = useCallback(async (job: DocumentJob, name: string | null, signal: AbortSignal) => {
    setPhase("read");
    const result = await follow<DocumentJob>(`/api/documents/${job.id}`, job, "processing",
      (current) => current.status === "processing" ? current.retryAfterMs : pollIntervalMs, jobWindowMs + 20_000, signal);
    if (result.status !== "completed") throw new ResponseError(result.status === "failed" ? result.message : "", false);
    const parts = sourceParts(prepareSource(result.text, "pdf"));
    if (!usableSource(parts[0])) throw new ResponseError(words.current.unreadable, false);
    const ready = { id: result.id, name, pages: result.pages, parts };
    setPdf(ready);
    setPart(1);
    setFile(null);
    return ready;
  }, []);

  const finish = useCallback(async (first: LessonStatus, signal: AbortSignal) => {
    setPhase("write");
    const result = await follow<LessonStatus>(`/api/lessons/${first.id}`, first, "generating", () => 3_000, 130_000, signal);
    if (result.status === "failed") throw new ResponseError(result.message, false);
    setLessonId(result.id);
    setPhase("done");
    router.refresh();
  }, [router]);

  const write = useCallback(async (input: LessonInput, signal: AbortSignal) => {
    setPhase("write");
    await finish(await request<LessonStatus>("/api/lessons", signal, 115_000, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input),
    }), signal);
  }, [finish]);

  // Pick up what was already under way: a lesson still being written, or a PDF that has no lesson yet.
  const waitingId = waiting?.id;
  const waitingName = waiting?.name ?? null;
  useEffect(() => {
    let disposed = false;
    queueMicrotask(() => {
      if (disposed) return;
      void run(async (signal) => {
        const { pendingId } = await request<LessonLibrary>("/api/lessons", signal, 12_000);
        if (pendingId) return finish({ id: pendingId, status: "generating" }, signal);
        if (!waitingId) return;
        await read(await request<DocumentJob>(`/api/documents/${waitingId}`, signal, 55_000), waitingName, signal);
        setPhase("ready");
      });
    });
    return () => {
      disposed = true;
      active.current?.abort();
      active.current = null;
    };
  }, [run, read, finish, waitingId, waitingName]);

  useEffect(() => {
    if (phase === "done") status.current?.focus({ preventScroll: true });
  }, [phase]);

  function choose(next: File | undefined) {
    if (!next) return;
    if (!next.size || !/\.pdf$/i.test(next.name) || (next.type && next.type !== "application/pdf")) return setProblem({ message: text.notPdf });
    if (next.size > maxPdfBytes) return setProblem({ message: text.tooBig });
    setProblem(null);
    setPdf(null);
    setFile(next);
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    choose(event.dataTransfer.files[0]);
  }

  /** The card gets shorter while it works, so bring its title back into view. */
  function begin(form: HTMLFormElement, job: Job) {
    void run(job);
    form.closest(".maker")?.scrollIntoView({ block: "start" });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    if (from === "text") {
      const passage = String(new FormData(form).get("sourceText") ?? "");
      if (!usableSource(prepareSource(passage, "text"))) return setProblem({ message: text.shortText });
      return begin(form, (signal) => write({ source: "text", text: passage, output }, signal));
    }
    if (pdf) return begin(form, (signal) => write({ source: "pdf", documentId: pdf.id, part, output }, signal));
    if (!file) {
      setProblem({ message: text.noFile });
      return picker.current?.focus();
    }
    const query = new URLSearchParams({ language: pdfLanguage });
    const name = Array.from(file.name).slice(0, 160).join("");
    // Kept between retries, so a lost answer never uploads or reads the same PDF twice.
    let ready: ReadPdf | null = null;
    begin(form, async (signal) => {
      ready ??= await upload(signal);
      // A long chapter makes several lessons, so the reader chooses where to start.
      if (ready.parts.length > 1) return setPhase("ready");
      await write({ source: "pdf", documentId: ready.id, part: 1, output }, signal);
    });

    async function upload(signal: AbortSignal) {
      setPhase("upload");
      const job = await request<DocumentJob>(`/api/documents?${query}`, signal, 55_000, {
        method: "POST", body: file,
        headers: { "content-type": "application/pdf", "x-scrollsensei-filename": encodeURIComponent(name) },
      });
      return read(job, name, signal);
    }
  }

  function restart() {
    setPhase("ready");
    setLessonId(null);
    setPdf(null);
    setFile(null);
    setProblem(null);
  }

  if (phase === "done" && lessonId) return <div ref={status} tabIndex={-1} className="maker-done" role="status">
    <Burst />
    <SenseiCompanion mood="hype" />
    <p className="maker-title">{text.done}</p>
    <ButtonLink href={`/lessons/${lessonId}`} className="cta">{text.open}</ButtonLink>
    <Button variant="quiet" onClick={restart}>{text.another}</Button>
  </div>;

  if (busy) {
    const steps = from === "text" ? (["write"] as const) : (["upload", "read", "write"] as const);
    const now = (steps as readonly string[]).indexOf(phase);
    return <div className="maker-busy">
      <div className="maker-sheets" data-busy="true" aria-hidden="true"><i /><i /><i /></div>
      <p role="status" className="maker-title">{text.working[phase]}</p>
      <ol className="maker-steps">
        {steps.map((step, index) => <li key={step} data-state={index < now ? "done" : index === now ? "now" : "next"} aria-current={index === now ? "step" : undefined}>
          <span aria-hidden="true">{index < now ? <Check size={16} /> : index + 1}</span>{text.steps[step]}
        </li>)}
      </ol>
      <p className="maker-hint">{phase === "write" ? text.mayLeave : text.stay}</p>
    </div>;
  }

  return <form className="maker-form" onSubmit={submit} noValidate>
    <div className="maker-tabs" role="group" aria-label={text.from}>
      {([["pdf", FileUp], ["text", ClipboardPaste]] as const).map(([key, Icon]) => <Button key={key} variant={from === key ? "raised" : "quiet"}
        aria-pressed={from === key} onClick={() => { setFrom(key); setProblem(null); }}><Icon size={18} aria-hidden="true" /> {text.sources[key]}</Button>)}
    </div>

    {from === "pdf" && (pdf ? <div className="maker-file">
      <FileText size={30} aria-hidden="true" />
      <p><strong>{pdf.name ?? text.yourPdf}</strong><span>{text.pages(pdf.pages)}</span></p>
      <Button variant="quiet" onClick={() => setPdf(null)}>{text.change}</Button>
    </div> : <label className="maker-drop" data-tour="upload" data-over={over} data-chosen={Boolean(file)}
      onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
      <input ref={picker} name="pdf" type="file" accept="application/pdf,.pdf" className="sr-only" aria-describedby={`${id}-limits`}
        onChange={(event) => { choose(event.target.files?.[0]); event.target.value = ""; }} />
      <span className="maker-sheets" aria-hidden="true"><i /><i /><i /></span>
      <strong>{file ? file.name : text.drop}</strong>
      <span id={`${id}-limits`}>{file ? text.change : text.limits}</span>
    </label>)}

    {from === "pdf" && pdf && pdf.parts.length > 1 && <fieldset className="maker-parts">
      <legend>{text.long(pdf.parts.length)}</legend>
      <div>{pdf.parts.map((opening, index) => <label key={index}>
        <input type="radio" name="part" checked={part === index + 1} onChange={() => setPart(index + 1)} />
        <span><strong>{text.part(index + 1)}</strong> <span lang={/\p{Script=Devanagari}/u.test(opening.slice(0, 90)) ? "hi" : "en"}>{opening.slice(0, 90)}…</span></span>
      </label>)}</div>
    </fieldset>}

    {from === "text" && <label className="maker-field"><span>{text.paste}</span>
      <textarea name="sourceText" rows={6} minLength={minSourceChars} maxLength={maxSourceChars} placeholder={text.pasteHint} />
    </label>}

    {from === "pdf" && file && <label className="maker-field maker-inline"><span>{text.pdfLanguage}</span>
      <select value={pdfLanguage} onChange={(event) => setPdfLanguage(event.target.value as DocumentLanguage)}>
        {Object.entries(documentLanguages).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
      </select>
    </label>}

    <fieldset className="maker-language">
      <legend>{text.lessonLanguage}</legend>
      <div>{lessonOutputs.map((code) => <label key={code}>
        <input type="radio" name="output" value={code} checked={output === code} onChange={() => setOutput(code)} />
        <span>{text.outputs[code]}</span>
      </label>)}</div>
      <p className="maker-hint">{text.otherLanguages}</p>
    </fieldset>

    {problem && <div className="maker-problem"><p role="alert">{problem.message}</p>
      {problem.retry && <Button variant="quiet" onClick={() => problem.retry && void run(problem.retry)}>{text.retry}</Button>}
    </div>}
    <Button type="submit" className="cta">{text.make}</Button>
  </form>;
}

/** The main thing to do on Home: one chapter in, one finished lesson out. */
export function LessonMaker({ waiting }: { waiting: WaitingPdf | null }) {
  const { language } = useLanguage();
  const text = useText().maker;
  const { state } = useProfile();

  return <Card as="section" className="maker" id="make-lesson" aria-labelledby="make-lesson-title" lang={language}>
    <h2 id="make-lesson-title">{text.title}</h2>
    <ul className="maker-gets" aria-label={text.gets}>
      {([[Headphones, text.get[0]], [Lightbulb, text.get[1]], [Zap, text.get[2]]] as const).map(([Icon, label]) =>
        <li key={label}><Icon size={18} aria-hidden="true" /> {label}</li>)}
    </ul>
    {state.status === "ready" ? <Maker waiting={waiting} /> : <div className="maker-form">
      <ButtonLink href="/auth/login" variant="quiet" className="maker-drop" data-tour="upload" tabIndex={-1} aria-hidden="true">
        <span className="maker-sheets" aria-hidden="true"><i /><i /><i /></span>
        <strong>{text.joinFirst}</strong>
        <span>{text.limits}</span>
      </ButtonLink>
      <ButtonLink href="/auth/login" className="cta">{text.join}</ButtonLink>
      <div className="action-row">
        {state.status !== "unavailable" && state.status !== "unconfigured" && <ButtonLink href="/profile" variant="quiet">{text.guest}</ButtonLink>}
        <ButtonLink href="/demo" variant="quiet"><BookOpenText size={18} aria-hidden="true" /> {text.sample}</ButtonLink>
      </div>
    </div>}
  </Card>;
}
