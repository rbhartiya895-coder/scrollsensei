import { existsSync } from "node:fs";
import { readFile, rename, writeFile } from "node:fs/promises";
import tamil from "../src/config/demo-narration-ta.json";
import { narrationAudioSchema, type NarrationAudio } from "../src/lib/audio/contracts";
import { localizedDemoLessons } from "../src/lib/lessons/demo";
import { lessonLanguageCodes, type LessonLanguage } from "../src/lib/lessons/languages";
import { renderNarration } from "../src/lib/sarvam/bulbul";

const manifestPath = "src/config/demo-localized-audio.json";
const model = "bulbul:v4-flash";

async function generate() {
  if (process.env.VERCEL === "1" || process.argv[2] !== "--generate-demo") {
    throw new Error("Run this development-only command with --generate-demo to authorize bundled demo generation.");
  }
  const requested = process.argv.slice(3);
  if (requested.some((code) => !(lessonLanguageCodes as readonly string[]).includes(code))) {
    throw new Error("Unknown demo language code.");
  }
  const manifest = (existsSync(manifestPath) ? JSON.parse(await readFile(manifestPath, "utf8")) :
    { ta: narrationAudioSchema.parse(tamil) }) as Partial<Record<LessonLanguage, NarrationAudio>>;
  for (const language of lessonLanguageCodes) {
    if (requested.length && !requested.includes(language)) continue;
    const path = `public/audio/bookmark-for-tomorrow-${language}.wav`;
    if (existsSync(path) && manifest[language]) continue;
    if (existsSync(path) || manifest[language]) throw new Error(`Incomplete local asset for ${language}. Review before retrying.`);
    const result = await renderNarration(localizedDemoLessons[language].narration, model);
    await writeFile(path, result.wav, { flag: "wx" });
    manifest[language] = narrationAudioSchema.parse(result.metadata);
    await writeFile(`${manifestPath}.tmp`, JSON.stringify(manifest, null, 2) + "\n");
    await rename(`${manifestPath}.tmp`, manifestPath);
    console.log(JSON.stringify({ language, model, ...result.usage, duration: result.metadata.duration }));
  }
}

void generate().catch((error: unknown) => {
  console.error("Demo narration stopped.", error instanceof Error ? error.message : "Unknown error");
  process.exitCode = 1;
});
