import "server-only";

import demoTranslations from "@/config/demo-translations.json";
import type { AnswerFeedback, LessonQuestion, LessonView } from "./contracts";
import { lessonLanguageCodes, type LessonLanguage } from "./languages";

const questions: (LessonQuestion & Omit<AnswerFeedback, "selectedIndex">)[] = [
  {
    id: "0c410f2d-7558-4680-a5ce-007cec860001",
    prompt: "What event did Meera use as her reading cue?",
    choices: ["Setting her alarm", "Putting her evening tea cup in the sink", "Getting a message from a friend", "Finishing dinner"],
    difficulty: "easy",
    correctIndex: 1,
    explanation: "Meera opened her book right after putting her evening tea cup in the sink.",
  },
  {
    id: "0c410f2d-7558-4680-a5ce-007cec860002",
    prompt: "What was Meera’s minimum on a busy day?",
    choices: ["Ten minutes of reading", "One full chapter", "Two pages", "One paragraph"],
    difficulty: "easy",
    correctIndex: 3,
    explanation: "A paragraph was enough for a busy day. Meera could stop there or keep reading.",
  },
  {
    id: "0c410f2d-7558-4680-a5ce-007cec860003",
    prompt: "Why did Meera write a few words on her bookmark?",
    choices: ["To remember where the story had left off", "To keep a tally of pages", "To plan which book to buy", "To record how long she had read"],
    difficulty: "medium",
    correctIndex: 0,
    explanation: "The words gave Meera a quick way back into the story when she opened the book again.",
  },
  {
    id: "0c410f2d-7558-4680-a5ce-007cec860004",
    prompt: "मीरा ने एक दिन पढ़ना छोड़ दिया। अगली शाम उसने क्या किया?",
    choices: ["दोगुने पन्ने पढ़े", "किताब बदल दी", "उसी संकेत के बाद एक अनुच्छेद पढ़ा", "सप्ताह खत्म होने का इंतज़ार किया"],
    difficulty: "medium",
    correctIndex: 2,
    explanation: "मीरा ने पिछली शाम की भरपाई नहीं की। उसने चाय का कप रखने के बाद फिर एक अनुच्छेद पढ़ा।",
  },
  {
    id: "0c410f2d-7558-4680-a5ce-007cec860005",
    prompt: "Which plan best applies Meera’s approach to a morning routine?",
    choices: ["Read whenever you feel motivated", "After breakfast, open a book you left ready and read a paragraph", "Finish a chapter before making breakfast every day", "Set a weekly page target and catch up on Sunday"],
    difficulty: "hard",
    correctIndex: 1,
    explanation: "Breakfast supplies a cue, the book is ready to open, and one paragraph gives you a small starting point.",
  },
];

export const demoLesson: LessonView = {
  id: "demo",
  title: "A Bookmark for Tomorrow",
  topic: "Build a reading habit",
  narration: [
    { language: "en", text: "Meera kept meaning to read after work. By the time she sat down, she had already opened her phone. So she chose a moment that happened every evening. After putting her tea cup in the sink, she would open the novel she had left on the table." },
    { language: "hi", text: "मीरा ने किताब वहीं रखी जहाँ वह शाम को बैठती थी। अब उसे किताब ढूँढ़ने या पढ़ने का समय तय करने की ज़रूरत नहीं थी। चाय का कप सिंक में रखते ही उसे याद आता कि अगला काम किताब खोलना है।" },
    { language: "en", text: "Her smallest goal was one paragraph. On a busy day, she could stop there. On a quiet evening, she might keep going. Before closing the book, she wrote a few words about the story on her bookmark so she could quickly pick it up again." },
    { language: "hi", text: "एक शाम मीरा पढ़ नहीं पाई। अगली शाम उसने दोगुना पढ़ने का लक्ष्य नहीं रखा। उसने चाय का कप रखा, किताब खोली, और फिर एक अनुच्छेद पढ़ा। तुम भी अपनी दिनचर्या में ऐसा कोई संकेत चुन सकते हो, जैसे नाश्ता खत्म करना। किताब पहले से पास रखो और अगली बार लौटने के लिए एक छोटा सा नोट छोड़ दो।" },
  ],
  takeaways: [
    "Tie reading to a moment that already happens in your day.",
    "Choose a minimum you can still do on a busy evening.",
    "Leave yourself a short note so you can pick up the story next time.",
  ],
  practicalAction: "Put a book by your usual seat. After your next cup of tea or meal, read one paragraph and jot a few words on a bookmark.",
  questions: questions.map(({ id, prompt, choices, difficulty }) => ({ id, prompt, choices, difficulty })),
};

function localizedDemo(language: LessonLanguage): LessonView {
  const values = demoTranslations[language];
  if (values.length !== 35) throw new Error(`Invalid demo translation for ${language}`);
  const [title, topic, ...content] = values;
  return {
    id: demoLesson.id, title, topic,
    narration: content.slice(0, 4).map((text) => ({ language, text })),
    takeaways: content.slice(4, 7),
    practicalAction: content[7],
    questions: demoLesson.questions.map(({ id, difficulty }, index) => {
      const offset = 8 + index * 5;
      return { id, difficulty, prompt: content[offset], choices: content.slice(offset + 1, offset + 5) };
    }),
  };
}

export const localizedDemoLessons = Object.fromEntries(
  lessonLanguageCodes.map((code) => [code, localizedDemo(code)]),
) as Record<LessonLanguage, LessonView>;

export function gradeDemoQuestion(questionId: string, selectedIndex: number): AnswerFeedback | null {
  const question = questions.find(({ id }) => id === questionId);
  return question ? { selectedIndex, correctIndex: question.correctIndex, explanation: question.explanation } : null;
}
