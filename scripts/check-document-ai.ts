import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { DocumentArchiveError } from "../src/lib/documents/archive";
import { readPdfUpload } from "../src/lib/documents/pdf";
import { SarvamError } from "../src/lib/sarvam/client";
import { downloadDocumentMarkdown, getDocumentParseStatus, submitDocumentParse } from "../src/lib/sarvam/document-ai";
import { originalSamplePdf } from "./sample-document";

async function check() {
  const startedAt = performance.now();
  const { pdf, statement } = originalSamplePdf();
  const validated = await readPdfUpload(new Request("https://scrollsensei.test/", {
    method: "POST", headers: { "content-type": "application/pdf" }, body: pdf,
  }));
  const id = await submitDocumentParse(validated, "en-IN", randomUUID());
  console.log("Sarvam accepted the original one-page PDF.");

  const deadline = AbortSignal.timeout(120_000);
  for (let attempts = 1; attempts <= 24; attempts++) {
    await wait(5_000, undefined, { signal: deadline });
    const result = await getDocumentParseStatus(id, deadline);
    if (result.status === "processing") continue;
    if (result.status !== "completed") throw new Error(`Parse ended in ${result.status}.`);
    const text = await downloadDocumentMarkdown(id, deadline);
    if (!text.replace(/\s+/g, " ").includes(statement) || result.pages !== 1) {
      throw new Error("The ZIP did not contain the expected original sentence and page count.");
    }
    console.log(`Document AI passed. Verified the original sentence in ${Buffer.byteLength(text)} Markdown bytes, ${result.pages} page, ${attempts} polls, ${Math.round(performance.now() - startedAt)} ms.`);
    return;
  }
  throw new Error("Document AI did not finish within the polling budget.");
}

check().catch((error: unknown) => {
  if (error instanceof SarvamError) console.error(`Document AI check failed [${error.code}]${error.status ? ` HTTP ${error.status}` : ""}.`);
  else if (error instanceof DocumentArchiveError) console.error(`Document AI check failed. ${error.message}`);
  else console.error("Document AI check failed while polling or verifying its output.");
  process.exitCode = 1;
});
