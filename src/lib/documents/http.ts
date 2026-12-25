import "server-only";

import { z } from "zod";
import { getProfileAccess } from "../supabase/profiles";
import { isDocumentLanguage } from "./config";
import { DocumentRequestError, getLatestPdfJob, getPdfJob, startPdfJob } from "./jobs";
import { PdfUploadError, readPdfUpload } from "./pdf";
import { DocumentStoreError } from "./store";

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "cache-control": "private, no-store" } });
}

async function asPlayer(action: (ownerId: string) => Promise<Response>) {
  try {
    const access = await getProfileAccess();
    if (access.status === "guest") return json({ message: "Start as a guest to upload a PDF." }, 401);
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
  return asPlayer(async (ownerId) => {
    const url = new URL(request.url);
    const origin = request.headers.get("origin");
    const fetchSite = request.headers.get("sec-fetch-site");
    // Next can construct the route URL from its listener address. Browser fetch metadata
    // verifies same-origin calls, and other clients fall back to the original Host header.
    const expectedOrigin = `${url.protocol}//${request.headers.get("host") ?? url.host}`;
    if (fetchSite === "cross-site" || fetchSite === "same-site" ||
        (origin && fetchSite !== "same-origin" && origin !== expectedOrigin)) {
      return json({ message: "Upload the PDF from ScrollSensei." }, 403);
    }
    const language = url.searchParams.get("language");
    if (!isDocumentLanguage(language)) return json({ message: "Choose a supported document language." }, 400);
    const job = await startPdfJob(ownerId, await readPdfUpload(request), language);
    return json(job, job.status === "processing" ? 202 : 200);
  });
}

export async function pdfJobStatus(id: string) {
  return asPlayer(async (ownerId) => {
    if (!z.uuid().safeParse(id).success) return json({ message: "PDF job not found." }, 404);
    return json(await getPdfJob(ownerId, id));
  });
}

export async function latestPdfJob() {
  return asPlayer(async (ownerId) => json({ job: await getLatestPdfJob(ownerId) }));
}
