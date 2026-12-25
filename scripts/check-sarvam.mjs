import { completeSarvamChat, SARVAM_MODEL, SarvamError } from "../src/lib/sarvam/client.ts";

const startedAt = performance.now();

try {
  const result = await completeSarvamChat({
    messages: [{ role: "user", content: "Reply with exactly OK and no other text." }],
    temperature: 0,
    max_tokens: 512,
  });

  if (result.model !== SARVAM_MODEL || result.content !== "OK") {
    console.error("Sarvam connectivity check returned an unexpected model or reply.");
    process.exitCode = 1;
  } else {
    const elapsedMs = Math.round(performance.now() - startedAt);
    console.log(`Sarvam Chat V2 connectivity passed. ${SARVAM_MODEL} replied OK in ${elapsedMs} ms.`);
    if (result.usage) {
      console.log(`Tokens used: ${result.usage.prompt_tokens} prompt, ${result.usage.completion_tokens} completion, ${result.usage.total_tokens} total.`);
    }
  }
} catch (error) {
  if (error instanceof SarvamError) {
    const status = error.status === undefined ? "" : ` (HTTP ${error.status})`;
    console.error(`Sarvam connectivity check failed [${error.code}]${status}. ${error.message}`);
  } else {
    console.error("Sarvam connectivity check failed unexpectedly.");
  }
  process.exitCode = 1;
}
