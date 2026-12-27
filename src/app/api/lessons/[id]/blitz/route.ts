import { z } from "zod";
import { JsonRequestError, readJsonInput } from "@/lib/http/json";
import { isSameOriginRequest } from "@/lib/http/origin";
import { blitzAction } from "@/lib/lessons/blitz";
import { BlitzConflict, chapterBlitz } from "@/lib/lessons/blitz-store";
import { getLearningAccess } from "@/lib/supabase/profiles";

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "cache-control": "private, no-store" } });
}

type Context = { params: Promise<{ id: string }> };

async function respond(request: Request, { params }: Context) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return reply({ message: "Lesson not found." }, 404);
  const access = await getLearningAccess();
  if (access.status === "onboarding") return reply({ message: "Finish setting up your player profile first." }, 403);
  if (access.status === "guest") return reply({ message: "Sign in to open this saved lesson." }, 401);
  if (access.status !== "authenticated") return reply({ message: "Player authentication is unavailable." }, 503);

  try {
    const action = request.method === "POST" ? await readJsonInput(request, blitzAction, 1024) : { action: "status" } as const;
    const state = await chapterBlitz(access.userId, id, action);
    return state ? reply(state) : reply({ message: "Lesson not found." }, 404);
  } catch (error) {
    if (error instanceof JsonRequestError) return reply({ message: error.message }, error.status);
    if (error instanceof BlitzConflict) return reply({ message: error.message }, 409);
    return reply({ message: "Chapter Blitz is unavailable. Try again." }, 503);
  }
}

export async function GET(request: Request, context: Context) {
  return respond(request, context);
}

export async function POST(request: Request, context: Context) {
  if (!isSameOriginRequest(request.headers)) return reply({ message: "Open Chapter Blitz from ScrollSensei." }, 403);
  return respond(request, context);
}
