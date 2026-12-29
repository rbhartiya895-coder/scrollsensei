import { openCoachSession } from "@/lib/lessons/coach-http";

export const maxDuration = 20;
type Context = { params: Promise<{ id: string; path: string[] }> };

export async function GET(request: Request, context: Context) {
  const { id, path } = await context.params;
  return openCoachSession(request, id, path);
}
