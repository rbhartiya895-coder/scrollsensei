import { pdfJobStatus } from "@/lib/documents/http";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return pdfJobStatus(request, (await params).id);
}
