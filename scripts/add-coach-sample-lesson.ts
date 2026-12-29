import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { demoLesson } from "../src/lib/lessons/demo";
import { lessonStore } from "../src/lib/lessons/store";

// Local trial helper. Gives the most recent guest on the test project one ready lesson, with no AI request.
const testHost = "bacgbwdmgxjrdcgjlgte.supabase.co";

async function main() {
  const { NEXT_PUBLIC_SUPABASE_URL: url = "", SUPABASE_SERVICE_ROLE_KEY: key = "", VERCEL } = process.env;
  if (VERCEL === "1" || !URL.canParse(url) || new URL(url).hostname !== testHost) throw new Error("This helper only runs against scrollsensei-test.");
  const admin = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 1_000 });
  if (error) throw new Error("Could not read test players.");
  const [guest] = data.users.filter((user) => user.is_anonymous)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  if (!guest || Date.now() - Date.parse(guest.created_at) > 86_400_000) throw new Error("Continue as a guest in the app first, then run this again.");

  const store = lessonStore(guest.id);
  const hash = createHash("sha256").update("voice coach sample lesson").digest("hex");
  const { lesson_id: id, is_new: isNew, refusal } = await store.reserve(hash, 2, null);
  if (!id) throw new Error(`Could not add the lesson (${refusal}).`);
  if (isNew) {
    const text = "Meera kept meaning to read after work, but she always opened her phone first. So she tied reading to something she already did. After putting her evening tea cup in the sink, she opened the novel on her table.";
    const parts = [text,
      "Her smallest goal was one paragraph. On a busy day she could stop there. On a quiet evening she kept going.",
      "Before closing the book, she wrote a few words on her bookmark, so she could quickly pick up the story again.",
      "One evening she missed her reading. The next day she did not try to catch up. She put her cup away, opened the book and read one paragraph."];
    const questions = Array.from({ length: 5 }, (_, index) => ({
      prompt: `Sample question ${index + 1}: what was Meera's cue for reading?`,
      choices: ["Her alarm", "Putting her tea cup in the sink", "A message", "Dinner"], difficulty: "easy" as const,
      correctIndex: 1, explanation: "She opened her book after putting her tea cup in the sink.", evidenceId: 1, sourceQuote: text.slice(0, 80),
    }));
    const generated = { lesson: {
      title: demoLesson.title, topic: demoLesson.topic, practicalAction: "Choose one daily cue and read a paragraph after it tomorrow.",
      narration: parts.map((part) => ({ language: "en" as const, text: part })),
      takeaways: ["Tie reading to something you already do.", "Make the smallest goal one paragraph.", "After a missed day, start again without catching up."]
        .map((point) => ({ text: point })), questions,
    }, model: "sample", attempts: 1, usage: [] };
    if (!await store.complete(id, generated as unknown as Parameters<typeof store.complete>[1])) throw new Error("Could not finish the sample lesson.");
  }
  console.log(`Ready: http://localhost:3002/lessons/${id}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Could not add the sample lesson.");
  process.exitCode = 1;
});
