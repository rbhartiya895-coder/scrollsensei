import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { coachContext, coachHeader, coachSeconds, coachTextLimit } from "../src/lib/lessons/coach-contracts";
import { closeCoachSession, openCoachSession } from "../src/lib/lessons/coach-http";
import { startCoachSession, type CoachEnd, type CoachPhase } from "../src/lib/lessons/coach-session";

const lessonId = "11111111-1111-4111-8111-111111111111";
const secret = "fixture-secret-key";
const path = ["orgs", "client-org", "workspaces", "client-space", "apps", "client-app", "url"];
const settings = {
  ENABLE_LIVE_AI: "true", ENABLE_VOICE_COACH: "true", SAMVAAD_API_KEY: secret,
  SAMVAAD_ORG_ID: "server-org", SAMVAAD_WORKSPACE_ID: "server-space", SAMVAAD_APP_ID: "server-app",
  NEXT_PUBLIC_APP_URL: "http://localhost:3000", VERCEL: undefined,
};

function configure(t: TestContext, changes: Record<string, string | undefined> = {}) {
  for (const [name, value] of Object.entries({ ...settings, ...changes })) {
    const before = process.env[name];
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
    t.after(() => {
      if (before === undefined) delete process.env[name];
      else process.env[name] = before;
    });
  }
}

function request(headers: Record<string, string> = {}) {
  return new Request(`http://localhost:3000/api/lessons/${lessonId}/coach/${path.join("/")}?interaction_type=call`, {
    headers: { host: "localhost:3000", "sec-fetch-site": "same-origin", [coachHeader]: "1", ...headers },
  });
}

function fakeStore(refusal: string | null = null) {
  const calls: string[] = [];
  const owned: NonNullable<Parameters<typeof openCoachSession>[3]> = (_request, _id, action) => action({ store: {
    async reserve(operation) { calls.push(`reserve ${operation}`); return { request_id: refusal ? null : "reservation", refusal }; },
    async finish(id, status) { calls.push(`${status} ${id}`); },
    async finishCoach() { calls.push("finished"); },
  } });
  return { calls, owned };
}

const signed = { url: "wss://runtime.sarvam.ai/socket?signature=abc", reference_id: "reference" };

test("returns Sarvam's response shape using server settings, after reserving a session", async (t) => {
  configure(t);
  const { calls, owned } = fakeStore();
  const fetch = t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    calls.push("sarvam");
    assert.equal(url, "https://apps.sarvam.ai/api/app-runtime/orgs/server-org/workspaces/server-space/apps/server-app/url?interaction_type=call");
    assert.equal(new Headers(init.headers).get("x-api-key"), secret);
    assert.equal(init.redirect, "error");
    return Response.json({ ...signed, api_key: secret });
  });
  const response = await openCoachSession(request(), lessonId, path, owned);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  const body = await response.text();
  assert.deepEqual(JSON.parse(body), signed);
  assert.equal(body.includes(secret), false);
  assert.deepEqual(calls, ["reserve voice_coach", "sarvam"]);
  assert.equal(fetch.mock.callCount(), 1);
});

test("spends nothing when the flag, header, origin, path or ownership is wrong", async (t) => {
  configure(t);
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json(signed));
  const { calls, owned } = fakeStore();
  const status = async (input: Request, segments = path, access = owned) => (await openCoachSession(input, lessonId, segments, access)).status;

  assert.equal(await status(request({ [coachHeader]: "" })), 403);
  assert.equal(await status(request({ "sec-fetch-site": "cross-site" })), 403);
  assert.equal(await status(request({ "sec-fetch-mode": "navigate" })), 403);
  assert.equal(await status(request({ origin: "https://elsewhere.example" })), 403);
  assert.equal(await status(request(), ["orgs", "a", "workspaces", "b", "apps", "c", "other"]), 404);
  assert.equal(await status(request(), path, async () => Response.json({ message: "Lesson not found." }, { status: 404 })), 404);
  for (const [name, value] of [["ENABLE_VOICE_COACH", undefined], ["ENABLE_VOICE_COACH", "TRUE"], ["ENABLE_LIVE_AI", undefined], ["ENABLE_LIVE_AI", "false"]] as const) {
    configure(t, { [name]: value });
    assert.equal(await status(request()), 503, `${name}=${value}`);
  }
  assert.deepEqual(calls, []);
  assert.equal(fetch.mock.callCount(), 0);
});

test("maps quota refusals to codes the page can explain, without asking Sarvam", async (t) => {
  configure(t);
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json(signed));
  for (const [refusal, status, code] of [["active_job", 409, "busy"], ["daily_limit", 429, "limit"], ["lesson_unavailable", 404, undefined]] as const) {
    const response = await openCoachSession(request(), lessonId, path, fakeStore(refusal).owned);
    assert.equal(response.status, status);
    assert.equal((await response.json()).code, code);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test("rejects unsafe socket addresses and releases the reservation without exposing details", async (t) => {
  configure(t);
  const logged = t.mock.method(console, "error", () => {});
  let answer: () => Response = () => Response.json(signed);
  t.mock.method(globalThis, "fetch", async () => answer());
  const urls = ["ws://runtime.sarvam.ai/s", "wss://sarvam.ai.evil.example/s", "wss://evilsarvam.ai/s", "wss://runtime.sarvam.ai:8443/s", "wss://user:pass@runtime.sarvam.ai/s", "wss://runtime.sarvam.ai/s#x", "not a url"];
  const answers = [...urls.map((url) => () => Response.json({ ...signed, url })), () => new Response("<html>", { status: 200 }),
    ...[401, 402, 429, 500].map((status) => () => new Response(`denied ${secret}`, { status }))];
  for (answer of answers) {
    const { calls, owned } = fakeStore();
    const response = await openCoachSession(request(), lessonId, path, owned);
    const body = await response.text();
    assert.equal(response.status, 502);
    assert.equal(JSON.parse(body).code, "unavailable");
    assert.equal(body.includes(secret), false);
    assert.deepEqual(calls, ["reserve voice_coach", "failed reservation"]);
  }
  assert.equal(JSON.stringify(logged.mock.calls.map((call) => call.arguments)).includes(secret), false);
});

test("closing a session releases the reader's place", async () => {
  const { calls, owned } = fakeStore();
  assert.equal((await closeCoachSession(request(), lessonId, owned)).status, 200);
  assert.deepEqual(calls, ["finished"]);
});

const lesson = {
  id: lessonId, title: "Small habits", topic: "Habits", takeaways: ["One.", "Two.", "Three."], practicalAction: "Read a page.",
  narration: [{ language: "en" as const, text: "a".repeat(2_900) }, { language: "en" as const, text: "b".repeat(900) }],
  questions: [{ id: "q", prompt: "SECRET QUESTION", choices: ["SECRET CHOICE"], difficulty: "easy" as const }],
};

test("tells Sensei about the chapter only, as bounded strings", () => {
  const context = coachContext(lesson as unknown as Parameters<typeof coachContext>[0], "en");
  assert.deepEqual(Object.keys(context.agent_variables), ["chapter_title", "chapter_points", "chapter_text", "reader_language"]);
  assert(Object.values(context.agent_variables).every((value) => typeof value === "string"));
  assert.equal(context.agent_variables.chapter_text.length, coachTextLimit);
  assert.match(context.agent_variables.chapter_points, /4\. Read a page\./);
  assert.match(context.initial_bot_message, /Small habits/);
  assert.equal(JSON.stringify(context).includes("SECRET"), false);
  assert.equal(coachContext(lesson as unknown as Parameters<typeof coachContext>[0], "hi").initial_language_name, "Hindi");
});

type Options = {
  baseUrl: string; apiKey: string; customHeaders: Record<string, string>; config: Record<string, unknown>;
  audioInterface: { start(capture: () => Promise<void>): Promise<void>; output(audio: Uint8Array, rate?: number): Promise<void> };
  telemetryCallback(event: { name: string; properties: object }): void;
  transcriptCallback(message: { role: string; content: string }): Promise<void>;
  stateCallback(state: string): void; endCallback(): Promise<void>;
};

function browser(t: TestContext, { microphone = async () => {}, startError }: { microphone?: () => Promise<void>; startError?: Error } = {}) {
  const listeners = new Map<string, () => void>();
  const globals = globalThis as unknown as { window?: unknown };
  globals.window = {
    addEventListener: (name: string, run: () => void) => listeners.set(name, run),
    removeEventListener: (name: string) => listeners.delete(name),
  };
  t.after(() => { delete globals.window; });
  const posts: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => { posts.push(`${init.method} ${url} ${init.keepalive}`); return Response.json({}); });
  const log: string[] = [];
  const seen = { phases: [] as CoachPhase[], captions: [] as string[], ends: [] as CoachEnd[], remaining: [] as number[] };
  let options: Options | undefined;
  class Agent {
    constructor(given: unknown) { options = given as Options; }
    async start() { log.push("start"); if (startError) throw startError; }
    async stop() { log.push("stop"); await options?.endCallback(); }
    mute() { log.push("mute"); }
    unmute() { log.push("unmute"); }
  }
  class Device {
    async start() { log.push("microphone open"); }
    async stop() { log.push("microphone closed"); }
    async output() {}
    interrupt() {}
  }
  const session = startCoachSession(lessonId, coachContext(lesson as never, "en"), {
    onPhase: (phase) => seen.phases.push(phase), onCaption: (role, text) => seen.captions.push(`${role}: ${text}`),
    onRemaining: (left) => seen.remaining.push(left), onEnd: (reason) => seen.ends.push(reason),
  }, { loadSdk: async () => ({ ConversationAgent: Agent, BrowserAudioInterface: Device }) as never, microphone });
  return { session, seen, posts, log, listeners, options: () => options! };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));

test("a refused microphone never asks for a session", async (t) => {
  const run = browser(t, { microphone: async () => { throw new Error("denied"); } });
  await settle();
  assert.deepEqual(run.seen.ends, ["microphone"]);
  assert.deepEqual([run.log, run.posts], [[], []]);
});

test("explains each refusal from the server and holds no place", async (t) => {
  for (const code of ["paused", "busy", "limit"] as const) {
    const run = browser(t, { startError: new Error(`Failed: 409 {"code":"${code}","message":"x"}`) });
    await settle();
    assert.deepEqual(run.seen.ends, [code]);
    assert.deepEqual(run.posts, []);
  }
});

test("connects through our route with placeholders and a random visitor ID, then ends once", async (t) => {
  const run = browser(t);
  await settle();
  const { baseUrl, apiKey, customHeaders, config, telemetryCallback, transcriptCallback, stateCallback } = run.options();
  assert.equal(baseUrl, `/api/lessons/${lessonId}/coach/`);
  assert.equal(apiKey, "");
  assert.deepEqual(customHeaders, { [coachHeader]: "1" });
  assert.equal(config.user_identifier_type, "custom");
  assert.match(String(config.user_identifier), /^[0-9a-f-]{36}$/);
  assert.notEqual(config.user_identifier, lessonId);
  telemetryCallback({ name: "ws_connected", properties: {} });
  stateCallback("speaking");
  await transcriptCallback({ role: "bot", content: " Hello " });
  assert.deepEqual(run.seen.phases, ["connecting", "listening", "speaking"]);
  assert.deepEqual(run.seen.captions, ["bot: Hello"]);
  assert.equal(run.seen.remaining[0], coachSeconds);
  run.session.setMuted(true);
  run.session.end();
  run.session.end();
  await settle();
  assert.deepEqual(run.seen.ends, ["finished"]);
  assert.deepEqual(run.posts, [`POST /api/lessons/${lessonId}/coach true`]);
  assert.deepEqual(run.log, ["start", "mute", "stop"]);
  assert.equal(run.listeners.size, 0);
});

test("leaving the page ends the call, and a late microphone is closed", async (t) => {
  const run = browser(t);
  await settle();
  run.options().telemetryCallback({ name: "ws_connected", properties: {} });
  run.listeners.get("pagehide")!();
  await run.options().audioInterface.start(async () => {});
  assert.deepEqual(run.seen.ends, ["finished"]);
  assert.equal(run.log.at(-1), "microphone closed");
});

test("reports a dropped connection", async (t) => {
  const run = browser(t);
  await settle();
  run.options().telemetryCallback({ name: "ws_connected", properties: {} });
  run.options().telemetryCallback({ name: "ws_disconnected", properties: { wasClean: false } });
  assert.deepEqual(run.seen.ends, ["dropped"]);
});

test("lets the last reply finish when Sarvam ends the call", async (t) => {
  const run = browser(t);
  await settle();
  run.options().telemetryCallback({ name: "ws_connected", properties: {} });
  await run.options().audioInterface.output(new Uint8Array(32_000), 16_000);
  await run.options().endCallback();
  run.options().telemetryCallback({ name: "ws_disconnected", properties: { wasClean: true } });
  assert.equal(run.seen.phases.at(-1), "closing");
  await new Promise((resolve) => setTimeout(resolve, 900));
  assert.deepEqual(run.seen.ends, []);
  await new Promise((resolve) => setTimeout(resolve, 900));
  assert.deepEqual(run.seen.ends, ["finished"]);
});

test("stops by itself at two minutes fifty seconds", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout"] });
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const run = browser(t);
  await settle();
  run.options().telemetryCallback({ name: "ws_connected", properties: {} });
  now = 169_000;
  t.mock.timers.tick(250);
  assert.deepEqual(run.seen.ends, []);
  now = 170_000;
  t.mock.timers.tick(250);
  assert.equal(coachSeconds, 170);
  assert.deepEqual(run.seen.ends, ["time"]);
});
