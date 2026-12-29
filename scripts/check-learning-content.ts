import { lessonOutputs } from "../src/lib/lessons/contracts";
import { generateLearningContent, LessonGenerationError } from "../src/lib/lessons/generate";
import { completeSarvamChat } from "../src/lib/sarvam/client";
import { prepareSource } from "../src/lib/lessons/source";

const passage = `The Cedar Lane Book Circle meets on the first Saturday of every month at the neighborhood library.
Members each choose one short passage to bring and read aloud. A rotating facilitator invites everyone to speak before opening a general discussion.
New members can borrow a copy from the library rather than buying the book. The group writes one open-ended question on a shared card at the end of each meeting.
The next facilitator uses that card to start the following discussion. In April the group moved from an evening time to a morning time because more members could attend.`;

// `npm run` arguments: en, hi or hinglish (the default).
const output = lessonOutputs.find((value) => value === process.argv[2]) ?? "hinglish";

async function check() {
  let request = 0;
  const startedAt = performance.now();
  const result = await generateLearningContent(prepareSource(passage, "text"), output, async (input, options) => {
    const attempt = ++request;
    const reply = await completeSarvamChat(input, options);
    const usage = reply.usage;
    console.log(usage
      ? `Attempt ${attempt}: ${usage.prompt_tokens} prompt + ${usage.completion_tokens} completion = ${usage.total_tokens} tokens.`
      : `Attempt ${attempt}: provider did not report token usage.`);
    return reply;
  });
  const words = result.lesson.narration.reduce((count, { text }) => count + text.split(/\s+/).length, 0);
  console.log(`Validated ${result.model} lesson in ${Math.round(performance.now() - startedAt)} ms after ${result.attempts} attempt(s).`);
  console.log(`${words} ${output} words, ${result.lesson.takeaways.length} takeaways, one practical action and ${result.lesson.questions.length} four-choice questions with verified source excerpts.`);
}

check().catch((error: unknown) => {
  console.error(`Lesson check failed: ${error instanceof LessonGenerationError ? error.failure : "unexpected error"}.`);
  process.exitCode = 1;
});
