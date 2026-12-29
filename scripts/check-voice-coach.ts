import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { requestVoiceCoach } from "./voice-coach-probe";

async function main() {
  const folder = process.argv[2];
  if (!folder || process.env.ENABLE_SAMVAAD_QA !== "true" || process.env.ENABLE_LIVE_AI !== "false" ||
      process.env.VERCEL === "1" || process.env.NODE_ENV === "production") {
    throw new Error("This check requires explicit development-only opt-in.");
  }
  const input = await readFile(join(folder, "synthetic.wav"));
  await writeFile(join(folder, "corrected-call.once"), "Reserved\n", { flag: "wx" });
  const started = Date.now();
  const result = await requestVoiceCoach(input);
  await writeFile(join(folder, "coach-reply.wav"), result.wav, { flag: "wx" });
  console.log(JSON.stringify({ milliseconds: Date.now() - started, heard: result.heard, reply: result.reply, wavBytes: result.wav.length }));
}

main().catch((error: unknown) => {
  const summary = error instanceof Error && /^Voice Agents (did not return|could not authorize)/.test(error.message)
    ? error.message : "The single-attempt Voice Agents smoke check did not produce a confirmed speech exchange.";
  console.error(summary);
  process.exitCode = 1;
});
