import "server-only";

import { createHash } from "node:crypto";
import { z } from "zod";
import { embedSearch, embeddingModel, embeddingVector } from "../sarvam/embeddings";
import type { LibrarySearchResponse } from "./search-contracts";

export const maxSearchLessons = 20;

export const searchLesson = z.object({
  id: z.uuid(),
  title: z.string(),
  topic: z.string(),
  takeaways: z.array(z.string()).length(3),
});

export type SearchLesson = z.infer<typeof searchLesson>;
export const cachedEmbedding = z.object({ lesson_id: z.uuid(), content_key: z.string(), embedding: embeddingVector });
export type CachedEmbedding = z.infer<typeof cachedEmbedding>;

export async function searchSavedLessons(
  query: string,
  lessons: SearchLesson[],
  cache: CachedEmbedding[],
  embed: typeof embedSearch = embedSearch,
) {
  const byId = new Map(cache.map((entry) => [entry.lesson_id, entry]));
  const candidates = lessons.slice(0, maxSearchLessons).map((lesson) => {
    // Only index the visible chapter summary fields. Never send notes, source PDFs or quiz content.
    const input = `title: ${lesson.title} | text: ${[lesson.topic, ...lesson.takeaways].join("\n")}`;
    const contentKey = createHash("sha256").update(embeddingModel).update("\0").update(input).digest("hex");
    const cached = byId.get(lesson.id);
    return { lesson, input, contentKey, vector: cached?.content_key === contentKey ? cached.embedding : null };
  });

  const matches: LibrarySearchResponse["matches"] = [];
  const updates: CachedEmbedding[] = [];
  const response: LibrarySearchResponse = {
    matches, searched: candidates.length, scopeLimited: lessons.length > maxSearchLessons,
  };
  if (!candidates.length) return { response, updates };

  const missing = candidates.filter((item) => item.vector === null);
  const { vectors: [queryVector, ...newVectors] } = await embed([
    `task: search result | query: ${query}`, ...missing.map((item) => item.input),
  ]);
  for (const [index, item] of missing.entries()) {
    item.vector = newVectors[index];
    updates.push({ lesson_id: item.lesson.id, content_key: item.contentKey, embedding: item.vector });
  }

  const ranked = candidates.map(({ lesson, vector }) => {
    const score = (vector ?? []).reduce((sum, value, index) => sum + value * queryVector[index], 0);
    return { lesson, score };
  }).sort((a, b) => b.score - a.score);
  for (const { lesson } of ranked.slice(0, 5)) {
    matches.push({ lessonId: lesson.id, title: lesson.title, topic: lesson.topic });
  }

  return { response, updates };
}
