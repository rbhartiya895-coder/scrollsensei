import assert from "node:assert/strict";
import { test } from "node:test";
import { searchSavedLessons, type SearchLesson } from "../src/lib/library/search";
import { librarySearchRequest } from "../src/lib/library/search-contracts";
import { embedSearch } from "../src/lib/sarvam/embeddings";

const axis = (index: number) => Array.from({ length: 768 }, (_, i) => Number(i === index));
const facing = axis(0);
const unrelated = axis(1);

function lesson(index: number, title: string): SearchLesson {
  return { id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`, title, topic: "Reading", takeaways: ["One", "Two", "Three"] };
}

test("accepts multilingual queries and rejects owner overrides, blanks and oversized input", () => {
  assert.deepEqual(librarySearchRequest.parse({ query: " पढ़ने की आदत " }), { query: "पढ़ने की आदत" });
  for (const input of [{ query: "   " }, { query: "two", ownerId: "other" }, { query: "a".repeat(241) }, { query: "\u200b\u200b\u200b" }]) {
    assert.equal(librarySearchRequest.safeParse(input).success, false);
  }
});

test("ranks by meaning, reuses cached chapter vectors, and re-embeds changed summaries", async () => {
  const a = lesson(1, "Planning a reading schedule");
  const b = lesson(2, "The history of printing");
  Object.assign(a, { rawPdf: "excluded text", correct_index: 1 });
  const first = await searchSavedLessons("reading habits", [b, a], [], async (input) => {
    assert.deepEqual(input, [
      "task: search result | query: reading habits",
      "title: The history of printing | text: Reading\nOne\nTwo\nThree",
      "title: Planning a reading schedule | text: Reading\nOne\nTwo\nThree",
    ]);
    return { vectors: [facing, unrelated, facing], totalTokens: 50 };
  });
  assert.deepEqual(first.response.matches.map((item) => item.lessonId), [a.id, b.id]);
  assert.deepEqual(Object.keys(first.response.matches[0]).sort(), ["lessonId", "title", "topic"]);

  const second = await searchSavedLessons("daily reading", [a, { ...b, title: "Typography" }], first.updates, async (input) => {
    assert.deepEqual(input, [
      "task: search result | query: daily reading",
      "title: Typography | text: Reading\nOne\nTwo\nThree",
    ]);
    return { vectors: [facing, unrelated], totalTokens: undefined };
  });
  assert.deepEqual(second.updates.map((item) => item.lesson_id), [b.id]);
});

test("empty library avoids inference and large libraries stay within one bounded batch", async () => {
  const empty = await searchSavedLessons("habit", [], [], async () => assert.fail("Unexpected provider call"));
  assert.deepEqual(empty.response, { matches: [], searched: 0, scopeLimited: false });
  const many = await searchSavedLessons("habit", Array.from({ length: 21 }, (_, i) => lesson(i, "A lesson")), [], async (input) => {
    assert.equal(input.length, 21);
    return { vectors: input.map(() => facing), totalTokens: undefined };
  });
  assert.equal(many.response.searched, 20);
  assert.equal(many.response.matches.length, 5);
  assert.equal(many.response.scopeLimited, true);
});

test("validates the provider wire format and does not retry rejected or malformed responses", async (t) => {
  const keyBefore = process.env.SARVAM_API_KEY;
  process.env.SARVAM_API_KEY = "fixture-key";
  t.after(() => {
    if (keyBefore === undefined) delete process.env.SARVAM_API_KEY;
    else process.env.SARVAM_API_KEY = keyBefore;
  });
  let status = 200;
  const data = [{ index: 1, embedding: unrelated }, { index: 0, embedding: facing }];
  const fetch = t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "https://api.sarvam.ai/v2/embeddings");
    assert.deepEqual(JSON.parse(String(init.body)), {
      input: ["query", "chapter"], model: "embeddinggemma-2", encoding_format: "float",
    });
    return Response.json({ model: "embeddinggemma-2", data, usage: { total_tokens: 4 } }, { status });
  });
  assert.deepEqual(await embedSearch(["query", "chapter"]), { vectors: [facing, unrelated], totalTokens: 4 });
  data[1].index = 1;
  await assert.rejects(embedSearch(["query", "chapter"]), { code: "invalid_response" });
  status = 429;
  await assert.rejects(embedSearch(["query", "chapter"]), { code: "rate_limit" });
  assert.equal(fetch.mock.callCount(), 3);
});
