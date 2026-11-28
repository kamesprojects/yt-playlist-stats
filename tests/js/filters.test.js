import assert from "node:assert/strict";
import { test } from "node:test";

import { SLIDER_MAX, countActiveFilters, defaultFilters, matchRanges, matchesFilters, minutesAtSlider, queryWords } from "../../public/js/core/filters.js";
import { video } from "./helpers.js";

const MAX_MINUTES = 60;
const passes = (v, overrides) => matchesFilters(v, { ...defaultFilters(), ...overrides }, MAX_MINUTES);

test("default filters let everything through", () => {
  assert.ok(passes(video(), {}));
  assert.deepEqual(countActiveFilters(defaultFilters()), { advanced: 0, total: 0 });
});

test("length slider is quadratic and open-ended at the top", () => {
  assert.equal(minutesAtSlider(0, MAX_MINUTES), 0);
  assert.equal(minutesAtSlider(50, MAX_MINUTES), 15);
  assert.equal(minutesAtSlider(SLIDER_MAX, MAX_MINUTES), Infinity);
  assert.ok(!passes(video({ duration: 20 * 60 }), { lengthTo: 50 }));
});

test("query matches all words in title or tags", () => {
  const v = video({ title: "Gradient Boost Part 1", tags: ["regression"] });
  assert.ok(passes(v, { query: "boost regression" }));
  assert.ok(!passes(v, { query: "boost lasso" }));
});

test("numeric and date bounds exclude videos with missing values", () => {
  assert.ok(passes(video({ views: 5000 }), { viewsMin: "1000", viewsMax: "6000" }));
  assert.ok(!passes(video({ views: null }), { viewsMin: "1" }));
  assert.ok(!passes(video({ date: null }), { uploadedFrom: "2020-01-01" }));
  assert.ok(passes(video({ date: "2021-06-01" }), { uploadedFrom: "2021-01-01", uploadedTo: "2021-12-31" }));
});

test("yes/no flags and tags", () => {
  const v = video({ chapters: [{ t: 0, title: "a" }], hd: false, tags: ["StatQuest"] });
  assert.ok(passes(v, { chapters: "yes", hd: "no", tag: "statquest" }));
  assert.ok(!passes(v, { chapters: "no" }));
});

test("countActiveFilters separates advanced filters", () => {
  assert.deepEqual(countActiveFilters({ ...defaultFilters(), query: "x", lengthFrom: 10, viewsMin: "5" }), { advanced: 1, total: 3 });
});

test("matchRanges finds every word case-insensitively and merges overlaps", () => {
  assert.deepEqual(queryWords("  neural  net "), ["neural", "net"]);
  assert.deepEqual(matchRanges("Neural Networks, neural nets", ["neural", "net"]), [[0, 6], [7, 10], [17, 23], [24, 27]]);
  assert.deepEqual(matchRanges("abcd", ["abc", "bcd"]), [[0, 4]]);
  assert.deepEqual(matchRanges("abc", []), []);
});
