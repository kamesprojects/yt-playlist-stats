/**
 * Single in-memory application state and a minimal publish/subscribe channel.
 *
 * Privacy rule: nothing here is ever written to localStorage, sessionStorage,
 * IndexedDB or cookies. A page reload starts from scratch by design.
 *
 * Update scopes passed to notify():
 *   "dataset" – a new playlist/CSV was loaded
 *   "filters" – filter values changed (recompute state.filtered)
 *   "plan"    – planner options or viewing progress changed
 *   "view"    – visibility toggles changed
 *   "table"   – sort, paging or expanded rows changed
 */

import { defaultFilters } from "./core/filters.js";
import { startOfToday } from "./core/format.js";

/** @typedef {"dataset"|"filters"|"plan"|"view"|"table"} Scope */

export const state = {
  /** @type {import("./core/model.js").Dataset|null} */
  dataset: null,
  /** @type {import("./core/model.js").Capabilities} */
  caps: /** @type {any} */ ({}),
  /** @type {import("./core/model.js").Video[]} videos passing the filters, playlist order */
  filtered: [],
  maxMinutes: 0,
  filters: defaultFilters(),
  view: {
    sections: { timeline: true, stats: true, planner: true, charts: true, table: true },
    stats: new Set(["count", "total", "average", "median", "longest", "views", "likes", "period"]),
    charts: new Set(["lengths", "cumulative", "years", "scatter", "top", "topics"]),
    columns: new Set(["n", "watched", "link", "duration", "date", "views", "likes", "likesPer1k", "chapters", "planDay"]),
  },
  plan: {
    mode: /** @type {"minutes"|"videos"} */ ("minutes"),
    minutesPerDay: 60,
    videosPerDay: 2,
    speed: 1,
    weekdays: new Set([0, 1, 2, 3, 4, 5, 6]),
    months: new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]),
    start: startOfToday(),
    onlyFiltered: true,
    /** @type {keyof typeof import("./core/plan.js").PLAN_ORDERS} */
    order: "playlist",
    /** @type {Set<number>} playlist positions the user marked as watched */
    watched: new Set(),
    /** minutes of video watched in addition to the marked videos, consumed in viewing order */
    watchedMinutes: 0,
  },
  /** @type {Map<number, {day: number, date: Date}>} plan entry per playlist position */
  planByVideo: new Map(),
  /** @type {Map<number, number>} watched seconds per playlist position (only videos with progress) */
  watchedByVideo: new Map(),
  sort: { key: "n", direction: 1 },
  page: 1,
  /** @type {Set<number>} playlist positions ticked in the select column (selection banner) */
  selected: new Set(),
  /** @type {Set<number>} playlist positions with an expanded detail row */
  expanded: new Set(),
  /** @type {Map<string, any>} transcript cache, key `${videoId}|${lang}`; value Transcript | "loading" | {error} */
  transcripts: new Map(),
  /** @type {Map<number, string>} selected transcript language per playlist position */
  transcriptLang: new Map(),
};

/** @type {Set<(scope: Scope) => void>} */
const listeners = new Set();

/** @param {(scope: Scope) => void} listener */
export const subscribe = (listener) => listeners.add(listener);

/** @param {Scope} scope */
export const notify = (scope) => listeners.forEach((listener) => listener(scope));
