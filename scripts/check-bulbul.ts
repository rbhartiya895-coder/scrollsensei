import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { demoLesson } from "../src/lib/lessons/demo";
import type { SpeechSegment } from "../src/lib/audio/contracts";
import { configuredBulbulModel, renderNarration } from "../src/lib/sarvam/bulbul";

const demo = process.argv.includes("--demo");
const clipPath = "public/audio/bookmark-for-tomorrow.wav";
const metadataPath = "src/config/demo-narration.json";
const sample: SpeechSegment[] = [
  { language: "en", text: "At the reading club, I leave a bookmark where I stopped. Tomorrow I can pick up the story right away." },
  { language: "hi", text: "हर शाम मैं किताब का एक अनुच्छेद पढ़ती हूँ। अगली बार वहीं से शुरू करने के लिए पन्ने पर एक छोटा सा निशान लगाती हूँ।" },
];

async function check() {
  if (demo && (existsSync(clipPath) || existsSync(metadataPath))) {
    console.error("The demo audio or its timing file already exists.");
    process.exitCode = 1;
    return;
  }
  const model = configuredBulbulModel();
  const segments = demo ? demoLesson.narration : sample;
  const start = performance.now();
  const result = await renderNarration(segments, model);
  if (demo) {
    await mkdir("public/audio", { recursive: true });
    await writeFile(clipPath, result.wav, { flag: "wx" });
    await writeFile(metadataPath, JSON.stringify(result.metadata) + "\n", { flag: "wx" });
  }
  console.log(JSON.stringify({
    model, demo, ...result.usage, latencyMs: Math.round(performance.now() - start),
    durationSeconds: result.metadata.duration, bytes: result.wav.length, segmentStarts: result.metadata.segmentStarts,
  }));
}

void check().catch((error: unknown) => {
  console.error("Bulbul check failed.", error instanceof Error ? error.constructor.name :
    "Unknown error", error && typeof error === "object" && "code" in error ? error.code : "");
  process.exitCode = 1;
});
