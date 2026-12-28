import { z } from "zod";
import { liveAiEnabled } from "@/lib/deployment";
import { JsonRequestError, readJsonInput } from "@/lib/http/json";
import { isSameOriginRequest } from "@/lib/http/origin";
import { privateJson } from "@/lib/lessons/extended-http";
import { cachedEmbedding, maxSearchLessons, searchLesson, searchSavedLessons } from "@/lib/library/search";
import { librarySearchRequest, type LibrarySearchError } from "@/lib/library/search-contracts";
import { SarvamError } from "@/lib/sarvam/client";
import { getLearningAccess } from "@/lib/supabase/profiles";
import { createServiceClient } from "@/lib/supabase/service";

export const maxDuration = 30;

function failure(status: number, code: LibrarySearchError["code"], message: string) {
  return privateJson({ code, message } satisfies LibrarySearchError, status);
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request.headers)) return failure(403, "origin", "Open your library from ScrollSensei.");

  try {
    const access = await getLearningAccess();
    if (access.status === "guest") return failure(401, "signed_out", "Sign in to search your library.");
    if (access.status === "onboarding") return failure(403, "onboarding_required", "Finish setting up your player profile first.");
    if (access.status !== "authenticated") return failure(503, "unavailable", "Player authentication is unavailable.");

    const { query } = await readJsonInput(request, librarySearchRequest, 2048);
    if (process.env.ENABLE_LIVE_AI?.trim() !== "true" || !liveAiEnabled() ||
      process.env.ENABLE_LIBRARY_SEMANTIC_SEARCH !== "true") {
      return failure(503, "paused", "Search by meaning is paused. You can still browse saved lessons.");
    }

    const ownerId = access.userId;
    const db = createServiceClient(3_000);
    if (!db || !process.env.SARVAM_API_KEY?.trim()) throw new Error("Search configuration is unavailable.");
    const saved = await db.from("lessons").select("id,title,topic,takeaways")
      .eq("owner_id", ownerId).eq("status", "completed")
      .order("created_at", { ascending: false }).order("id").limit(maxSearchLessons + 1);
    if (saved.error) throw saved.error;
    const lessons = z.array(searchLesson).parse(saved.data);
    if (!lessons.length) return privateJson({ matches: [], searched: 0, scopeLimited: false });

    const [cached, reservation] = await Promise.all([
      db.from("library_search_embeddings").select("lesson_id,content_key,embedding")
        .eq("owner_id", ownerId).in("lesson_id", lessons.slice(0, maxSearchLessons).map(({ id }) => id)),
      db.rpc("reserve_library_search", { p_owner_id: ownerId }),
    ]);
    if (reservation.error || cached.error) throw new Error("Search storage is unavailable.");
    if (reservation.data === "cooldown") return failure(429, "cooldown", "Wait 30 seconds between searches.");
    if (reservation.data === "daily_limit") return failure(429, "daily_limit", "Today's search limit has been reached.");
    if (reservation.data !== "reserved") throw new Error("Search reservation was denied.");

    const { response, updates } = await searchSavedLessons(query, lessons, z.array(cachedEmbedding).parse(cached.data));
    if (updates.length) {
      const stored = await db.from("library_search_embeddings").upsert(
        updates.map((item) => ({ ...item, owner_id: ownerId })),
        { onConflict: "owner_id,lesson_id" },
      );
      if (stored.error) throw stored.error;
    }
    return privateJson(response);
  } catch (error) {
    if (error instanceof JsonRequestError) return failure(error.status, "invalid_request", "Send a search query of 3 to 240 characters.");
    if (error instanceof SarvamError) {
      if (error.code === "timeout") return failure(504, "provider_timeout", "Search timed out. Please try again shortly.");
      if (error.code === "rate_limit") return failure(429, "provider_busy", "Search is busy. Please try again shortly.");
    }
    return failure(503, "unavailable", "Search is temporarily unavailable. You can still browse saved lessons.");
  }
}
