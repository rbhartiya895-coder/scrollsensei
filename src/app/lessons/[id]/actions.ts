"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { isSameOriginRequest } from "@/lib/http/origin";
import { lessonStore } from "@/lib/lessons/store";
import { getLearningAccess } from "@/lib/supabase/profiles";

export async function markLessonRead(id: string) {
  if (!z.uuid().safeParse(id).success || !isSameOriginRequest(await headers())) return false;
  const access = await getLearningAccess();
  if (access.status !== "authenticated") return false;
  try {
    const marked = await lessonStore(access.userId).markRead(id);
    if (marked) revalidatePath("/library");
    return marked;
  } catch {
    return false;
  }
}
