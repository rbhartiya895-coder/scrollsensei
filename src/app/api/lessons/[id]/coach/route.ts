import { closeCoachSession } from "@/lib/lessons/coach-http";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  return closeCoachSession(request, id);
}
