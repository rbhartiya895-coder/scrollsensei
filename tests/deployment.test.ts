import assert from "node:assert/strict";
import { test } from "node:test";
import { POST as answerDemo } from "../src/app/api/demo/answer/route";
import { liveAiEnabled, secureSessionCookies } from "../src/lib/deployment";
import { isSameOriginRequest } from "../src/lib/http/origin";
import { lessonContentSchema, questionContentSchema } from "../src/lib/lessons/contracts";
import { demoLesson } from "../src/lib/lessons/demo";

const appOrigin = "https://scrollsensei.example";

async function withEnvironment(values: Record<string, string>, check: () => void | Promise<void>) {
  const original = { ...process.env };
  try {
    Object.assign(process.env, values);
    await check();
  } finally {
    for (const key of Object.keys(values)) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
  }
}

test("production mutations require the configured origin and matching host", async () => {
  await withEnvironment({ VERCEL: "1", NEXT_PUBLIC_APP_URL: appOrigin }, () => {
    const valid = { host: "scrollsensei.example", origin: appOrigin };
    assert.equal(isSameOriginRequest(new Headers(valid)), true);
    assert.equal(isSameOriginRequest(new Headers({ host: valid.host, "sec-fetch-site": "same-origin" })), false);
    assert.equal(isSameOriginRequest(new Headers({ ...valid, origin: "null" })), false);
    assert.equal(isSameOriginRequest(new Headers({ ...valid, origin: "https://other.example", "sec-fetch-site": "same-origin" })), false);
    assert.equal(isSameOriginRequest(new Headers({ ...valid, "sec-fetch-site": "same-site" })), false);
    assert.equal(isSameOriginRequest(new Headers({ ...valid, host: "preview.example", "x-forwarded-host": valid.host })), false);
    assert.equal(isSameOriginRequest(new Headers({ host: valid.host, "sec-fetch-site": "same-origin" }), { polling: true }), true);
    assert.equal(isSameOriginRequest(new Headers({ host: valid.host, "sec-fetch-mode": "navigate" }), { polling: true }), false);
    assert.equal(isSameOriginRequest(new Headers({ ...valid, "sec-fetch-site": "cross-site" }), { polling: true }), false);
  });
});

test("paid operations on Vercel require a valid HTTPS origin, CAPTCHA configuration and opt-in", async () => {
  await withEnvironment({ VERCEL: "1", NEXT_PUBLIC_APP_URL: appOrigin, NEXT_PUBLIC_TURNSTILE_SITE_KEY: "", ENABLE_LIVE_AI: "" }, () => {
    assert.equal(secureSessionCookies(), true);
    assert.equal(liveAiEnabled(), false);
    process.env.ENABLE_LIVE_AI = "true";
    assert.equal(liveAiEnabled(), false);
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = "test-site-key";
    assert.equal(liveAiEnabled(), true);
    process.env.ENABLE_LIVE_AI = "false";
    assert.equal(liveAiEnabled(), false);
    process.env.ENABLE_LIVE_AI = "true";
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
    assert.equal(liveAiEnabled(), false);
    assert.equal(isSameOriginRequest(new Headers({ host: "localhost:3000", origin: "http://localhost:3000" })), false);
  });
  await withEnvironment({ VERCEL: "", NODE_ENV: "test", NEXT_PUBLIC_APP_URL: "", ENABLE_LIVE_AI: "" }, () => {
    assert.equal(isSameOriginRequest(new Headers({ host: "127.0.0.1:3195", origin: "http://127.0.0.1:3195" })), true);
    assert.equal(liveAiEnabled(), true);
  });
});

test("the bundled demo has five private answer keys and grades through a bounded public route", async () => {
  const { id, questions, ...content } = demoLesson;
  assert.equal(id, "demo");
  assert.equal(lessonContentSchema.safeParse(content).success, true);
  assert.deepEqual([...new Set(content.narration.map(({ language }) => language))], ["en", "hi"]);
  assert.equal(questions.length, 5);

  await withEnvironment({ VERCEL: "1", NEXT_PUBLIC_APP_URL: appOrigin, ENABLE_LIVE_AI: "false" }, async () => {
    const request = (body: unknown, origin = appOrigin) => answerDemo(new Request(`${appOrigin}/api/demo/answer`, {
      method: "POST",
      headers: { origin, host: "scrollsensei.example", "content-type": "application/json" },
      body: JSON.stringify(body),
    }));
    for (const question of questions) {
      const { id: questionId, ...publicQuestion } = question;
      assert.equal(questionContentSchema.safeParse(publicQuestion).success, true);
      assert.equal(new Set(question.choices).size, 4);
      const response = await request({ questionId, choiceIndex: 2 });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("cache-control"), "private, no-store");
      const answer = await response.json();
      assert.equal(answer.selectedIndex, 2);
      assert.ok(Number.isInteger(answer.correctIndex) && question.choices[answer.correctIndex]);
      assert.ok(answer.explanation.length > 0);
    }
    const [first] = questions;
    assert.equal((await request({ questionId: first.id, choiceIndex: 4 })).status, 422);
    assert.equal((await request({ questionId: "d2893edc-2fd3-4dfe-bbd3-cc11dee038b6", choiceIndex: 0 })).status, 404);
    assert.equal((await request({ questionId: first.id, choiceIndex: 0, text: "x".repeat(1024) })).status, 413);
    assert.equal((await request({ questionId: first.id, choiceIndex: 0 }, "https://other.example")).status, 403);
  });
});
