import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { maxClipBytes } from "../src/lib/audio/wav";
import { collectWalkthroughDub, submitWalkthroughDub, validateWalkthroughSource } from "../src/lib/sarvam/walkthrough-dubbing";

async function main() {
  const [action, folder, source, unexpected] = process.argv.slice(2);
  if (!folder || unexpected || (action === "submit" ? !source : action !== "collect" || source)) {
    throw new Error("Use submit <private output folder> <approved source WAV> or collect <private output folder>.");
  }
  const receipt = join(folder, "job-id.txt");
  if (action === "submit") {
    if (process.env.ENABLE_WALKTHROUGH_DUB !== "true" || process.env.VERCEL === "1" || process.env.NODE_ENV === "production") {
      throw new Error("Dubbing submission requires explicit local opt-in.");
    }
    if (!process.env.SARVAM_API_KEY?.trim()) throw new Error("Set the authorized development SARVAM_API_KEY.");
    const file = await stat(source);
    if (!file.isFile() || file.size > maxClipBytes) throw new Error("Provide a bounded PCM WAV source.");
    const wav = await readFile(source);
    validateWalkthroughSource(wav);
    await mkdir(folder, { recursive: true });
    // Reserve before creating a provider job. A rerun cannot automatically create a second job in this folder.
    await writeFile(join(folder, "submitted.once"), "Reserved\n", { flag: "wx" });
    await submitWalkthroughDub(wav, (id) => writeFile(receipt, id + "\n", { flag: "wx" }));
    console.log("One dubbing job submitted. Use collect to check the same job and fetch exports.");
    return;
  }

  const result = await collectWalkthroughDub((await readFile(receipt, "utf8")).trim());
  if (!result) {
    console.log("The existing job has no complete audio and subtitle pair yet.");
    return;
  }
  await writeFile(join(folder, "walkthrough-hi.wav"), result.wav);
  await writeFile(join(folder, "walkthrough-hi.vtt"), result.vtt);
  console.log("Hindi WAV and WebVTT exported to the private output folder.");
}

main().catch((error: unknown) => {
  const code = (error as NodeJS.ErrnoException).code;
  console.error(code === "EEXIST" ? "A submission is already reserved here. Collect or inspect the existing job."
    : code ? "The input or private output folder could not be read or written."
      : error instanceof Error ? error.message : "The walkthrough check failed.");
  process.exitCode = 1;
});
