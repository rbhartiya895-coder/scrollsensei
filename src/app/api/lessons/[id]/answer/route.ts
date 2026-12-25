import { answerLesson } from "@/lib/lessons/http";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return answerLesson(request, (await params).id);
}
