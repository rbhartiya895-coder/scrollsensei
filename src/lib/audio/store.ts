import "server-only";

import type { BulbulModel } from "../sarvam/bulbul";
import { createServiceClient } from "../supabase/service";
import { narrationAudioSchema, type AudioState, type NarrationAudio } from "./contracts";

export const audioFailureMessages = {
  unavailable: "Narration generation is temporarily unavailable.",
  rate_limited: "Sarvam is busy. Try again in a moment.",
  timeout: "Narration took too long. Try again when you’re ready.",
  invalid_audio: "Sarvam returned audio that could not be played.",
  storage: "Narration could not be saved. Try again later.",
} as const;
export type AudioFailure = keyof typeof audioFailureMessages;

type AudioRow = {
  id: string;
  status: "generating" | "ready" | "failed";
  metadata: unknown;
  failure: AudioFailure | null;
  expires_at: string;
};
type Reservation = { audio_id: string | null; is_new: boolean; refusal: "active_job" | "daily_limit" | "lesson_unavailable" | null };

export class AudioStoreError extends Error {}

export function audioStore(ownerId: string, lessonId: string, sourceHash: string) {
  const db = createServiceClient();
  const storage = createServiceClient(15_000)?.storage.from("lesson-audio");
  if (!db || !storage) throw new AudioStoreError();

  const location = (id: string) => `${ownerId}/${lessonId}/${id}.wav`;
  const scopedRows = () => db.from("lesson_audio").select("id,status,metadata,failure,expires_at")
    .eq("owner_id", ownerId).eq("lesson_id", lessonId).eq("source_hash", sourceHash);

  async function present(row: AudioRow | null): Promise<AudioState> {
    if (!row) return { status: "missing" };
    if (row.status === "generating" && Date.parse(row.expires_at) > Date.now()) return { status: "generating" };
    if (row.status !== "ready") {
      return { status: "failed", message: audioFailureMessages[row.failure ?? "timeout"] };
    }
    const metadata = narrationAudioSchema.safeParse(row.metadata);
    if (!metadata.success) throw new AudioStoreError();
    const { data, error } = await storage!.createSignedUrl(location(row.id), 1800);
    if (error || !data) throw new AudioStoreError();
    return { status: "ready", track: { ...metadata.data, url: data.signedUrl } };
  }

  return {
    async read(id?: string) {
      const query = scopedRows();
      const { data, error } = await (id ? query.eq("id", id) :
        query.order("created_at", { ascending: false }).order("id", { ascending: false }).limit(1)).maybeSingle<AudioRow>();
      if (error) throw new AudioStoreError();
      return present(data);
    },
    async reserve(model: BulbulModel) {
      const { data, error } = await db.rpc("reserve_lesson_audio", {
        p_owner_id: ownerId, p_lesson_id: lessonId, p_source_hash: sourceHash, p_model: model,
      }).single<Reservation>();
      if (error || !data) throw new AudioStoreError();
      return data;
    },
    async upload(id: string, wav: Buffer) {
      const { error } = await storage.upload(location(id), wav,
        { contentType: "audio/wav", cacheControl: "0", upsert: false });
      if (error) throw new AudioStoreError();
    },
    async remove(id: string) {
      // Called only for the current reservation after a known failure. The path is never shared.
      await storage.remove([location(id)]).catch(() => {});
    },
    async complete(id: string, metadata: NarrationAudio, usage: { calls: number; submittedCharacters: number }) {
      const { error, data } = await db.from("lesson_audio").update({
        status: "ready", metadata, provider_calls: usage.calls, submitted_characters: usage.submittedCharacters,
      }).eq("id", id).eq("owner_id", ownerId).eq("lesson_id", lessonId)
        .eq("status", "generating").gt("expires_at", new Date().toISOString()).select("id").maybeSingle();
      if (error) throw new AudioStoreError();
      return Boolean(data);
    },
    async fail(id: string, failure: AudioFailure) {
      const { error } = await db.from("lesson_audio").update({ status: "failed", failure })
        .eq("id", id).eq("owner_id", ownerId).eq("lesson_id", lessonId).eq("status", "generating");
      if (error) throw new AudioStoreError();
    },
  };
}
