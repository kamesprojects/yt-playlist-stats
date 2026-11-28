import assert from "node:assert/strict";
import { test } from "node:test";

import { displayTags } from "../../public/js/core/model.js";
import { video } from "./helpers.js";

test("displayTags hides tags that repeat the channel name and duplicates", () => {
  const v = video({
    channel: "StatQuest with Josh Starmer",
    tags: ["Josh Starmer", "StatQuest", "statquest", "Machine Learning", "machine-learning", "Statistics", "Cross Validation"],
  });
  assert.deepEqual(displayTags(v, 3), ["Machine Learning", "Statistics", "Cross Validation"]);
  assert.deepEqual(displayTags(v, 1), ["Machine Learning"]);
});

test("displayTags keeps all tags when the channel is unknown", () => {
  assert.deepEqual(displayTags(video({ channel: null, tags: ["StatQuest", "AI"] }), 3), ["StatQuest", "AI"]);
});

test("displayTags compares whole words, so short tags inside the channel name stay", () => {
  const v = video({ channel: "3Blue1Brown", tags: ["3blue1brown", "Blue", "3Blue1Brown linear algebra", "AI"] });
  assert.deepEqual(displayTags(v, 3), ["Blue", "AI"]);
});
