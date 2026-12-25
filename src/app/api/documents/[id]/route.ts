import { pdfJobStatus } from "@/lib/documents/http";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return pdfJobStatus((await params).id);
}
