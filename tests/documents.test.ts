import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { crc32, deflateRawSync } from "node:zlib";
import { originalSamplePdf } from "../scripts/sample-document";
import { DocumentArchiveError, extractMarkdown, maxArchiveBytes, readArchiveBody } from "../src/lib/documents/archive";
import { isDocumentLanguage, maxPdfBytes, maxTextBytes } from "../src/lib/documents/config";
import { PdfUploadError, readPdfUpload } from "../src/lib/documents/pdf";
import { SarvamError } from "../src/lib/sarvam/client";
import { downloadDocumentMarkdown, getDocumentParseStatus, hasReadableMarkdown, submitDocumentParse } from "../src/lib/sarvam/document-ai";

function upload(body: BodyInit, type = "application/pdf") {
  return new Request("https://scrollsensei.test/", { method: "POST", body, headers: { "content-type": type } });
}

function markdownZip(name: string, text: string) {
  const fileName = Buffer.from(name);
  const markdown = Buffer.from(text);
  const compressed = deflateRawSync(markdown);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(crc32(markdown), 14);
  local.writeUInt32LE(compressed.length, 18);
  local.writeUInt32LE(markdown.length, 22);
  local.writeUInt16LE(fileName.length, 26);

  const directory = Buffer.alloc(46);
  directory.writeUInt32LE(0x02014b50);
  directory.writeUInt16LE(20, 4);
  local.copy(directory, 6, 4, 30);

  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(directory.length + fileName.length, 12);
  end.writeUInt32LE(local.length + fileName.length + compressed.length, 16);
  return Buffer.concat([local, fileName, compressed, directory, fileName, end]);
}

test("server verifies the PDF signature, trailer, MIME type, and sizes", async () => {
  const { pdf } = originalSamplePdf();
  assert.deepEqual(await readPdfUpload(upload(pdf)), pdf);
  await assert.rejects(readPdfUpload(upload(pdf, "text/plain")), { status: 415 });
  await assert.rejects(readPdfUpload(upload("")), { status: 400 });
  await assert.rejects(readPdfUpload(upload("not a PDF")), { status: 422 });
  await assert.rejects(readPdfUpload(upload("%PDF-1.4\ntruncated")), { status: 422 });
  await assert.rejects(readPdfUpload(upload(Buffer.alloc(maxPdfBytes + 1))), { status: 413 });
  const oversized = upload(pdf);
  oversized.headers.set("content-length", String(maxPdfBytes + 1));
  await assert.rejects(readPdfUpload(oversized), PdfUploadError);
  assert.equal(isDocumentLanguage("en-IN"), true);
  assert.equal(isDocumentLanguage("hi-IN"), true);
  assert.equal(isDocumentLanguage("fr-FR"), false);
});

test("only bounded UTF-8 Markdown becomes untrusted text", async () => {
  const signal = new AbortController().signal;
  const text = "# Reading notes\n\nहर दिन नया सीखें। <script>alert(1)</script>";
  assert.equal(await extractMarkdown(markdownZip("chapter.pdf/chapter.md", text), signal), text);
  assert.equal(hasReadableMarkdown(text), true);
  assert.equal(hasReadableMarkdown("\n<!-- page 1 -->\n<br />\n---\n![](blank.png)"), false);
  assert.equal(await extractMarkdown(markdownZip("chapter.md", ""), signal), "");
  await assert.rejects(extractMarkdown(markdownZip("../chapter.md", "text"), signal), DocumentArchiveError);
  await assert.rejects(extractMarkdown(markdownZip("chapter.md", "a".repeat(maxTextBytes + 1)), signal), DocumentArchiveError);
  await assert.rejects(extractMarkdown(markdownZip("chapter.html", "text"), signal), DocumentArchiveError);
  await assert.rejects(extractMarkdown(Buffer.from("invalid zip"), signal), DocumentArchiveError);
  await assert.rejects(readArchiveBody(new Response(Buffer.alloc(maxArchiveBytes + 1))), DocumentArchiveError);
  await assert.rejects(extractMarkdown(markdownZip("chapter.md", "text"), AbortSignal.abort()), { name: "AbortError" });
});

test("Parse forwards language and a stable key, with no retries for uncertain submissions", async (t) => {
  process.env.SARVAM_API_KEY = "fake-key-for-test";
  const id = randomUUID();
  const { pdf } = originalSamplePdf();
  const send = t.mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
    assert.equal(input, "https://api.sarvam.ai/doc-ai/v1/job/parse");
    assert.equal(new Headers(init.headers).get("idempotency-key"), id);
    const form = init.body as FormData;
    assert.equal(form.get("language"), "hi-IN");
    assert.equal(form.get("output_format"), "md");
    assert.equal((form.get("file") as File).type, "application/pdf");
    return Response.json({}, { status: 503 });
  });
  await assert.rejects(submitDocumentParse(pdf, "hi-IN", id), { code: "unavailable", status: 503 });
  assert.equal(send.mock.callCount(), 1);
});

test("failed, rejected, partial, empty and timed out jobs cannot produce lesson input", async (t) => {
  process.env.SARVAM_API_KEY = "fake-key-for-test";
  const id = randomUUID();
  let providerStatus = "failed";
  let pages = { pages_total: 2, pages_succeeded: 2, pages_failed: 0 };
  t.mock.method(globalThis, "fetch", async () => Response.json({ job_id: id, status: providerStatus, usage: pages }));
  assert.deepEqual(await getDocumentParseStatus(id), { status: "failed" });
  providerStatus = "rejected";
  assert.deepEqual(await getDocumentParseStatus(id), { status: "rejected" });
  providerStatus = "partially_completed";
  assert.deepEqual(await getDocumentParseStatus(id), { status: "partial" });
  providerStatus = "completed";
  pages = { pages_total: 2, pages_succeeded: 1, pages_failed: 1 };
  assert.deepEqual(await getDocumentParseStatus(id), { status: "partial" });
  pages = { pages_total: 0, pages_succeeded: 0, pages_failed: 0 };
  assert.deepEqual(await getDocumentParseStatus(id), { status: "empty" });

  t.mock.restoreAll();
  t.mock.method(globalThis, "fetch", async (_input: string, init: RequestInit) => {
    init.signal?.throwIfAborted();
    throw new Error("Unexpected call without an aborted signal");
  });
  await assert.rejects(getDocumentParseStatus(id, AbortSignal.abort()), (error) =>
    error instanceof SarvamError && error.code === "timeout");
});

test("archive fetch uses the signed storage host without the Sarvam credential", async (t) => {
  process.env.SARVAM_API_KEY = "fake-key-for-test";
  const id = randomUUID();
  const zip = markdownZip("chapter.md", "# Original test sentence");
  let host = "saas-prod-akshar-uploads.s3.ap-south-1.amazonaws.com";
  const send = t.mock.method(globalThis, "fetch", async (input: string | URL, init: RequestInit) => {
    const url = new URL(input);
    if (url.hostname === "api.sarvam.ai") {
      return Response.json({ url: `https://${host}/test`, method: "GET", headers: { "api-subscription-key": "ignore" } });
    }
    assert.equal(url.hostname, "saas-prod-akshar-uploads.s3.ap-south-1.amazonaws.com");
    assert.equal(new Headers(init.headers).has("api-subscription-key"), false);
    assert.equal(init.redirect, "error");
    return new Response(zip);
  });
  assert.equal(await downloadDocumentMarkdown(id), "# Original test sentence");
  host = "example.invalid";
  await assert.rejects(downloadDocumentMarkdown(id), DocumentArchiveError);
  assert.equal(send.mock.callCount(), 3);
});
