import { z } from "zod";
import { documentStore } from "@/lib/documents/store";
import { getLearningAccess } from "@/lib/supabase/profiles";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
  const access = await getLearningAccess();
  if (access.status === "onboarding") return new Response(null, { status: 403, headers });
  if (access.status === "guest") return new Response(null, { status: 401, headers });
  if (access.status !== "authenticated") return new Response(null, { status: 503, headers });
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return new Response(null, { status: 404, headers });
  try {
    const url = await documentStore(access.userId).originalUrl(id.data);
    return url ? new Response(null, { status: 303, headers: { ...headers, Location: url } }) :
      new Response(null, { status: 404, headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
