"use client";

import { useEffect, useState, type FormEvent } from "react";
import { BookOpen } from "lucide-react";
import { useProfile } from "@/components/profile/profile-provider";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { maxSourceChars, minSourceChars, type LessonInput, type LessonLibrary, type LessonStatus } from "@/lib/lessons/contracts";
import { PdfUpload } from "./pdf-upload";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: "no-store" });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) throw new Error(body?.message ?? "Could not check the lesson. Try again.");
  return body;
}

function LessonStudio({ documentId, liveEnabled }: { documentId: string | null; liveEnabled: boolean }) {
  const [source, setSource] = useState<LessonInput["source"]>("text");
  const [library, setLibrary] = useState<LessonLibrary | null>(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [readyId, setReadyId] = useState<string | null>(null);
  const pendingId = library?.pendingId;

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)]);
    void request<LessonLibrary>("/api/lessons", { signal }).then((data) => {
      setLibrary(data);
      setLoading(false);
    }).catch((reason: unknown) => {
      if (controller.signal.aborted) return;
      setLoading(false);
      setError(reason instanceof Error && reason.name === "Error" ? reason.message : "Your saved lessons could not be loaded.");
    });
    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    if (!pendingId) return;
    const controller = new AbortController();
    const deadline = Date.now() + 130_000;
    let timer: number;
    async function poll() {
      try {
        const result = await request<LessonStatus>(`/api/lessons/${pendingId}`, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)]),
        });
        if (controller.signal.aborted) return;
        if (result.status === "generating" && Date.now() < deadline) {
          timer = window.setTimeout(poll, 3_000);
          return;
        }
        if (result.status === "completed") setReadyId(result.id);
        else setError(result.status === "failed" ? result.message : "Lesson status could not be confirmed.");
        setLibrary((current) => current && { ...current, pendingId: null });
        if (result.status !== "generating") setRevision((current) => current + 1);
      } catch (reason) {
        if (controller.signal.aborted) return;
        setLibrary((current) => current && { ...current, pendingId: null });
        setError(reason instanceof Error && reason.name === "Error" ? reason.message : "Lesson status could not be confirmed.");
      }
    }
    timer = window.setTimeout(poll, 3_000);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [pendingId]);

  function reloadLibrary() {
    setLoading(true);
    setError(null);
    setRevision((current) => current + 1);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (generating || pendingId || loading || !library) return;
    const input: LessonInput = source === "pdf" && documentId ? { source, documentId }
      : { source: "text", text: String(new FormData(event.currentTarget).get("sourceText") ?? "") };
    setGenerating(true);
    setError(null);
    setReadyId(null);
    try {
      const result = await request<LessonStatus>("/api/lessons", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify(input), signal: AbortSignal.timeout(115_000),
      });
      if (result.status === "failed") setError(result.message);
      else if (result.status === "completed") {
        setReadyId(result.id);
        setRevision((current) => current + 1);
      } else setLibrary((current) => current && { ...current, pendingId: result.id });
    } catch (reason) {
      setError(reason instanceof Error && reason.name === "Error" ? reason.message : "Generation could not be confirmed. Check saved lessons for progress.");
    } finally {
      setGenerating(false);
    }
  }

  const busy = generating || Boolean(pendingId);

  return (
    <div className="lesson-studio-body">
      {liveEnabled && <form className="lesson-form" onSubmit={submit} aria-busy={busy}>
        <label>
          <span>Lesson source</span>
          <select value={source} disabled={busy} onChange={(event) => setSource(event.target.value === "pdf" ? "pdf" : "text")}>
            <option value="text">Paste source text</option>
            <option value="pdf" disabled={!documentId}>Use extracted PDF text</option>
          </select>
        </label>
        {source === "text" && <label>
          <span>Source text</span>
          <textarea name="sourceText" rows={5} minLength={minSourceChars} maxLength={maxSourceChars} required disabled={busy}
            placeholder="Paste a passage with enough detail for five questions." />
        </label>}
        <Button type="submit" disabled={loading || busy || !library || (source === "pdf" && !documentId)}>Generate lesson</Button>
      </form>}
      {busy && <div className="lesson-loading" role="status">
        <p>Creating your bilingual lesson and five questions…</p>
        <div className="lesson-shimmer" aria-hidden="true" />
        <div className="lesson-shimmer lesson-shimmer-short" aria-hidden="true" />
      </div>}
      {error && <div className="lesson-feedback"><p role="alert">{error}</p><Button variant="quiet" onClick={reloadLibrary}>Check saved lessons</Button></div>}
      {readyId && <div className="lesson-feedback"><p role="status">Your lesson is ready.</p><ButtonLink href={`/lessons/${readyId}`}>Open lesson</ButtonLink></div>}
      <section aria-labelledby="saved-lessons-title" className="lesson-library" aria-busy={loading}>
        <h3 id="saved-lessons-title">Saved lessons</h3>
        {loading && <p role="status">Loading saved lessons…</p>}
        {!loading && library?.lessons.length === 0 && <p>Your generated lessons will appear here.</p>}
        {library && library.lessons.length > 0 && <ul className="lesson-cards">
          {library.lessons.map(({ id, title, topic }) => <li key={id}>
            <Card as="article" className="lesson-card">
              <p>{topic}</p>
              <h4>{title}</h4>
              <ButtonLink href={`/lessons/${id}`} variant="quiet">Read lesson<span className="lesson-link-label"> {title}</span></ButtonLink>
            </Card>
          </li>)}
        </ul>}
      </section>
    </div>
  );
}

export function LearningWorkspace({ liveEnabled }: { liveEnabled: boolean }) {
  const { state } = useProfile();
  const [documentId, setDocumentId] = useState<string | null>(null);

  return <>
    <PdfUpload onDocumentReady={setDocumentId} liveEnabled={liveEnabled} />
    <Card as="section" className="lesson-studio" aria-labelledby="lesson-studio-title">
      <div className="lesson-studio-header">
        <span className="upload-icon" aria-hidden="true"><BookOpen size={25} /></span>
        <div>
          <h2 id="lesson-studio-title">Make a reading lesson</h2>
          <p>{liveEnabled ? "Turn a passage into a bilingual explanation and five practice questions." : "New lesson generation is paused."}</p>
        </div>
      </div>
      {state.status === "ready" ? <LessonStudio documentId={documentId} liveEnabled={liveEnabled} /> :
        liveEnabled && <ButtonLink href="/profile" variant="quiet">Set up a profile to create lessons</ButtonLink>}
    </Card>
  </>;
}
