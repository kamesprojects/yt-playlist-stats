import assert from "node:assert/strict";
import { test } from "node:test";

import { countWords, toBlocks, toMarkdown } from "../../public/js/core/transcript.js";
import { video } from "./helpers.js";

const segments = [
  { t: 0, text: "Hello there." },
  { t: 30, text: "Still intro" },
  { t: 65, text: "end of intro." },
  { t: 70, text: "New part" },
  { t: 200, text: "Long tail without a full stop" },
];

test("toBlocks groups ~1 minute paragraphs and inserts chapter headings", () => {
  assert.deepEqual(toBlocks(segments, [{ t: 0, title: "Intro" }, { t: 120, title: "Main" }]), [
    { heading: "Intro" },
    { t: 0, text: "Hello there. Still intro end of intro." },
    { t: 70, text: "New part" },
    { heading: "Main" },
    { t: 200, text: "Long tail without a full stop" },
  ]);
});

test("countWords", () => {
  assert.equal(countWords({ segments }), 15);
});

test("toMarkdown contains front matter, chapters and timestamped paragraphs", () => {
  const v = video({ title: 'Say "hi"', chapters: [{ t: 0, title: "Intro" }], tags: ["ml"] });
  const md = toMarkdown(v, { id: v.id, lang: "en", auto: true, segments });
  assert.match(md, /^---\ntitle: "Say \\"hi\\""/);
  assert.match(md, /transcript: en \(automatic\)/);
  assert.match(md, /- \[00:00\]\(https:\/\/www\.youtube\.com\/watch\?v=Gv9_4yMHFhI&t=0s\) Intro/);
  assert.match(md, /\*\*\[01:10\]\(.*&t=70s\)\*\* New part/);
});
