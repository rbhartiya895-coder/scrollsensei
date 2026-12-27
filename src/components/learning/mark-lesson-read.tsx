"use client";

import { useState, useTransition } from "react";
import { markLessonRead } from "@/app/lessons/[id]/actions";
import { Button } from "@/components/ui/button";

export function MarkLessonRead({ lessonId, initiallyRead }: { lessonId: string; initiallyRead: boolean }) {
  const [read, setRead] = useState(initiallyRead);
  const [error, setError] = useState(false);
  const [pending, start] = useTransition();
  return <div className="library-actions">
    <Button type="button" variant="quiet" disabled={pending || read} onClick={() => start(async () => {
      setError(false);
      if (await markLessonRead(lessonId)) setRead(true);
      else setError(true);
    })}>{read ? "Reading complete" : pending ? "Saving…" : "Mark reading complete"}</Button>
    {read && <span role="status">Saved to your library.</span>}
    {error && <span role="alert">Could not save reading progress. Try again.</span>}
  </div>;
}
