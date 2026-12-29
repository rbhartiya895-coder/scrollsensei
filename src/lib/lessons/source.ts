import { maxSourceChars, minSourceChars } from "./contracts";

function normalize(text: string) {
  return text.normalize("NFC").replace(/\s+/g, " ").trim();
}

export function prepareSource(text: string, source: "pdf" | "text") {
  const readable = source === "pdf"
    ? text.replace(/data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+/gi, " ").replace(/<!--[\s\S]*?-->/g, " ")
    : text;
  return normalize(readable.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " "));
}

export function usableSource(source: string) {
  return source.length >= minSourceChars && source.length <= maxSourceChars &&
    (source.match(/\p{L}[\p{L}\p{M}]*/gu)?.length ?? 0) >= 22;
}

/** Splits a long chapter into even parts that each fit one lesson, cutting after a sentence where it can. */
export function sourceParts(source: string) {
  const comfortable = maxSourceChars - 1_000;
  const parts: string[] = [];
  let rest = source;
  while (rest.length > maxSourceChars) {
    const target = Math.ceil(rest.length / Math.ceil(rest.length / comfortable));
    const tail = rest.slice(target - 800, target);
    const sentence = Math.max(...[". ", "? ", "! ", "। "].map((end) => tail.lastIndexOf(end)));
    const space = tail.lastIndexOf(" ");
    const cut = sentence >= 0 ? target - 800 + sentence + 1 : space >= 0 ? target - 800 + space : target;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  return [...parts, rest];
}
