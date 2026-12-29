// The platform splitter ends a sentence after these, which would turn "Mr. Joshi asked" into "Joshi asked".
const title = /(?:^|[\s("“‘])(?:Mr|Mrs|Ms|Dr|Prof|St|Smt|Shri|Sri|Rev|Capt|Col|Gen|Lt|डॉ|प्रो|श्री)\.\s*$/u;
const numbered = /(?:^|[\s("“‘])(?:No|Rs|Fig|Ch|Vol|Sec)\.\s*$/u;

/** Splits text into whole sentences. Joining the parts always gives the original text. */
export function sentences(text: string, language: "en" | "hi" = "en") {
  const parts: string[] = [];
  let open = "";
  for (const { segment } of new Intl.Segmenter(language, { granularity: "sentence" }).segment(text)) {
    if (open && numbered.test(open) && !/^\p{N}/u.test(segment)) {
      parts.push(open);
      open = "";
    }
    open += segment;
    if (title.test(open) || numbered.test(open)) continue;
    parts.push(open);
    open = "";
  }
  if (open) parts.push(open);
  return parts;
}
