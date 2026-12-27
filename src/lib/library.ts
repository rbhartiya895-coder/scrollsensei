import "server-only";

import { z } from "zod";
import { createServiceClient } from "@/lib/supabase/service";

const librarySchema = z.object({
  books: z.array(z.object({
    id: z.uuid(), original_name: z.string().nullable(), original_saved: z.boolean(),
    pages: z.number().nullable(), status: z.enum(["submitting", "processing", "completed", "failed"]),
  })),
  lessons: z.array(z.object({
    id: z.uuid(), title: z.string(), topic: z.string(), document_job_id: z.uuid().nullable(),
    read_at: z.string().nullable(), answered: z.int().min(0).max(5),
  })),
});

export async function readLibrary(ownerId: string) {
  const db = createServiceClient();
  if (!db) throw new Error("Library storage is unavailable.");
  const result = await db.rpc("get_player_library", { p_owner_id: ownerId });
  if (result.error) throw new Error("Library storage is unavailable.");
  return librarySchema.parse(result.data);
}
