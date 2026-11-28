import assert from "node:assert/strict";
import { test } from "node:test";

import { toIsoDate } from "../../public/js/core/format.js";
import { computePlan } from "../../public/js/core/plan.js";
import { video } from "./helpers.js";

const ALL_DAYS = new Set([0, 1, 2, 3, 4, 5, 6]);
const ALL_MONTHS = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
const START = new Date(2026, 10, 30); // Monday 30 Nov 2026

const options = (overrides = {}) => ({
  mode: "minutes", minutesPerDay: 60, videosPerDay: 2, speed: 1, weekdays: ALL_DAYS, months: ALL_MONTHS, start: START, ...overrides,
});
const videos = (...minutes) => minutes.map((m, i) => video({ n: i + 1, duration: m * 60 }));

test("minutes mode packs videos while they fit the budget", () => {
  const plan = computePlan(videos(30, 20, 20, 50), options());
  assert.deepEqual(plan.days.map((d) => d.videos.map((v) => v.n)), [[1, 2], [3], [4]]);
});

test("a video longer than the budget still gets its own day", () => {
  const plan = computePlan(videos(90, 10), options());
  assert.deepEqual(plan.days.map((d) => d.videos.length), [1, 1]);
});

test("playback speed shortens watch time", () => {
  // 3 × 30 min at 1.5× = 60 min: fits one day instead of two.
  assert.equal(computePlan(videos(30, 30, 30), options()).days.length, 2);
  const plan = computePlan(videos(30, 30, 30), options({ speed: 1.5 }));
  assert.equal(plan.days.length, 1);
  assert.equal(plan.watchSeconds, 3600);
});

test("videos mode, allowed weekdays and paused months", () => {
  const plan = computePlan(videos(10, 10, 10, 10, 10), options({
    mode: "videos", videosPerDay: 2, weekdays: new Set([0]), months: new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
  }));
  // Mondays only, December paused: 30 Nov, then 4 Jan and 11 Jan.
  assert.deepEqual(plan.days.map((d) => toIsoDate(d.date)), ["2026-11-30", "2027-01-04", "2027-01-11"]);
  assert.equal(toIsoDate(plan.end), "2027-01-11");
});

test("errors for empty input and impossible calendars", () => {
  assert.ok("error" in computePlan([], options()));
  assert.ok("error" in computePlan(videos(10), options({ weekdays: new Set() })));
});
