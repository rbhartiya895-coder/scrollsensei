import { latestPdfJob, uploadPdf } from "@/lib/documents/http";

export const runtime = "nodejs";
export const maxDuration = 60;

export const POST = uploadPdf;
export const GET = latestPdfJob;
