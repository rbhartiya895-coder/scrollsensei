import { readLessonStatus } from "@/lib/lessons/http";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return readLessonStatus((await params).id);
}
