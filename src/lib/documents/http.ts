import "server-only";

import { z } from "zod";
import { liveAiEnabled } from "../deployment";
import { isSameOriginRequest } from "../http/origin";
import { getLearningAccess } from "../supabase/profiles";
import { isDocumentLanguage } from "./config";
import { DocumentRequestError, getLatestPdfJob, getPdfJob, startPdfJob } from "./jobs";
import { PdfUploadError, readPdfUpload } from "./pdf";
import { DocumentStoreError } from "./store";

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "cache-control": "private, no-store" } });
}

async function asPlayer(action: (ownerId: string) => Promise<Response>) {
  try {
    const access = await getLearningAccess();
    if (access.status === "onboarding") return json({ message: "Finish setting up your player profile first.", code: "onboarding_required" }, 403);
    if (access.status === "guest") return json({ message: "Sign in or start as a guest to upload a PDF." }, 401);
    if (access.status !== "authenticated") return json({ message: "Player authentication is unavailable." }, 503);
    return await action(access.userId);
  } catch (error) {
    if (error instanceof DocumentRequestError || error instanceof PdfUploadError) {
      return json({ message: error.message }, error.status);
    }
    if (error instanceof DocumentStoreError) return json({ message: error.message }, 503);
    return json({ message: "The PDF request could not be completed." }, 500);
  }
}

export async function uploadPdf(request: Request) {
  if (!isSameOriginRequest(request.headers)) return json({ message: "Upload the PDF from ScrollSensei." }, 403);
  return asPlayer(async (ownerId) => {
    if (!liveAiEnabled()) return json({ message: "New PDF uploads are paused. Try the free demo lesson." }, 503);
    const url = new URL(request.url);
    const language = url.searchParams.get("language");
    if (!isDocumentLanguage(language)) return json({ message: "Choose a supported document language." }, 400);
    const encodedName = request.headers.get("x-scrollsensei-filename") ?? "";
    let name = "";
    if (encodedName.length <= 2_000) {
      try {
        const decoded = decodeURIComponent(encodedName).replace(/[\p{Cc}\p{Cf}/\\]/gu, "").trim();
        name = Array.from(decoded).slice(0, 160).join("");
      } catch {
        // An invalid optional filename does not block PDF extraction.
      }
    }
    const job = await startPdfJob(ownerId, await readPdfUpload(request), language, name || null);
    return json(job, job.status === "processing" ? 202 : 200);
  });
}

export async function pdfJobStatus(request: Request, id: string) {
  if (!isSameOriginRequest(request.headers, { polling: true })) {
    return json({ message: "Check the PDF from ScrollSensei." }, 403);
  }
  return asPlayer(async (ownerId) => {
    if (!z.uuid().safeParse(id).success) return json({ message: "PDF job not found." }, 404);
    return json(await getPdfJob(ownerId, id));
  });
}

export async function latestPdfJob() {
  return asPlayer(async (ownerId) => json({ job: await getLatestPdfJob(ownerId) }));
}
