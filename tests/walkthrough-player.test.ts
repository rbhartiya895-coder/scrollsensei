import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import { cueAt, walkthroughDub } from "../src/lib/audio/walkthrough";

test("the Hindi player's lines match the bundled subtitles, in order and within the audio", () => {
  const vtt = readFileSync("public/audio/walkthrough-hi.vtt", "utf8").replace(/\r\n/g, "\n");
  const stamp = (seconds: number) => `00:00:${seconds.toFixed(3).padStart(6, "0")}`;
  assert.equal(vtt, "WEBVTT\n\n" + walkthroughDub.cues.map((cue) => `${stamp(cue.start)} --> ${stamp(cue.end)}\n${cue.text}`).join("\n\n") + "\n");
  let previous = 0;
  for (const { start, end } of walkthroughDub.cues) {
    assert.ok(start >= previous && end > start && end <= walkthroughDub.duration);
    previous = end;
  }
  assert.ok(statSync("public" + walkthroughDub.url).size < 400_000);
});

test("the current line follows playback and holds through pauses", () => {
  assert.deepEqual([0, 0.6, 2.5, 2.747, 11, 11.355, 19.4, 60].map(cueAt), [0, 0, 0, 1, 2, 3, 4, 4]);
});
