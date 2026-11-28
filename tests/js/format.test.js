import assert from "node:assert/strict";
import { test } from "node:test";

import { formatClock, formatHuman, formatMinutes, formatOffset, fromIsoDate, median, toIsoDate } from "../../public/js/core/format.js";

test("formatClock", () => {
  assert.equal(formatClock(0), "0:00:00");
  assert.equal(formatClock(107_435), "29:50:35");
});

test("formatOffset", () => {
  assert.equal(formatOffset(95), "01:35");
  assert.equal(formatOffset(3723), "1:02:03");
});

test("formatHuman and formatMinutes", () => {
  assert.equal(formatHuman(107_435), "29 h 51 min");
  assert.equal(formatHuman(2700), "45 min");
  assert.equal(formatMinutes(45), "45 min");
  assert.equal(formatMinutes(66), "1 h 06");
});

test("median", () => {
  assert.equal(median([]), 0);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 2, 3]), 2.5);
});

test("ISO date round trip uses local calendar dates", () => {
  assert.equal(toIsoDate(fromIsoDate("2027-01-03")), "2027-01-03");
});
