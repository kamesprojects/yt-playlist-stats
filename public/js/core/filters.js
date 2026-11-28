/**
 * Video filtering. Pure functions: no DOM, no state.
 *
 * @typedef {Object} Filters  Empty string = filter inactive.
 * @property {string} query           lower-case words, all must appear in title or tags
 * @property {number} lengthFrom      slider position 0..SLIDER_MAX
 * @property {number} lengthTo        slider position 0..SLIDER_MAX (SLIDER_MAX = no upper bound)
 * @property {string} topic
 * @property {string} uploadedFrom    "YYYY-MM-DD"
 * @property {string} uploadedTo      "YYYY-MM-DD"
 * @property {string} viewsMin
 * @property {string} viewsMax
 * @property {string} likesPer1kMin
 * @property {string} commentsMin
 * @property {string} positionFrom
 * @property {string} positionTo
 * @property {""|"yes"|"no"} chapters
 * @property {""|"yes"|"no"} hd
 * @property {""|"yes"|"no"} captions
 * @property {string} channel
 * @property {string} tag             lower-case tag
 */

export const SLIDER_MAX = 100;

/** @param {string} query lower-case search text @returns {string[]} its words, empty for a blank query */
export const queryWords = (query) => query.split(/\s+/).filter(Boolean);

/**
 * Where the search words occur in `text`, for highlighting.
 * @param {string} text
 * @param {string[]} words lower-case search words
 * @returns {[number, number][]} sorted, non-overlapping [start, end) ranges
 */
export function matchRanges(text, words) {
  const lower = text.toLowerCase();
  const ranges = [];
  for (const word of words) {
    for (let at = lower.indexOf(word); at >= 0; at = lower.indexOf(word, at + word.length)) ranges.push([at, at + word.length]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const [start, end] of ranges) {
    const last = merged.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

const ADVANCED_KEYS = ["uploadedFrom", "uploadedTo", "viewsMin", "viewsMax", "likesPer1kMin", "commentsMin",
  "positionFrom", "positionTo", "chapters", "hd", "captions", "channel", "tag"];

/** @returns {Filters} all filters inactive */
export const defaultFilters = () => ({
  query: "", lengthFrom: 0, lengthTo: SLIDER_MAX, topic: "",
  ...Object.fromEntries(ADVANCED_KEYS.map((k) => [k, ""])),
});

/**
 * Slider position -> minutes on a quadratic scale (fine control for short videos).
 * @param {number} position 0..SLIDER_MAX
 * @param {number} maxMinutes longest video in the dataset
 * @returns {number} minutes; Infinity at SLIDER_MAX
 */
export const minutesAtSlider = (position, maxMinutes) =>
  position >= SLIDER_MAX ? Infinity : maxMinutes * (position / SLIDER_MAX) ** 2;

const matchesFlag = (flag, value) => !flag || (flag === "yes") === Boolean(value);
const atLeast = (bound, value) => bound === "" || (value != null && value >= Number(bound));
const atMost = (bound, value) => bound === "" || (value != null && value <= Number(bound));

/**
 * @param {import("./model.js").Video} video
 * @param {Filters} f
 * @param {number} maxMinutes longest video in the dataset (for the length slider scale)
 * @returns {boolean} true when the video passes every active filter
 */
export function matchesFilters(video, f, maxMinutes) {
  const minutes = video.duration / 60;
  return (!f.query || queryWords(f.query).every((word) => video.searchText.includes(word)))
    && minutes >= minutesAtSlider(f.lengthFrom, maxMinutes) - 1e-9
    && minutes <= minutesAtSlider(f.lengthTo, maxMinutes) + 1e-9
    && (!f.topic || video.topic === f.topic)
    && (!f.uploadedFrom || (video.date != null && video.date >= f.uploadedFrom))
    && (!f.uploadedTo || (video.date != null && video.date <= f.uploadedTo))
    && atLeast(f.viewsMin, video.views) && atMost(f.viewsMax, video.views)
    && atLeast(f.likesPer1kMin, video.likesPer1k)
    && atLeast(f.commentsMin, video.comments)
    && atLeast(f.positionFrom, video.n) && atMost(f.positionTo, video.n)
    && matchesFlag(f.chapters, video.chapterCount > 0)
    && matchesFlag(f.hd, video.hd)
    && matchesFlag(f.captions, video.captions)
    && (!f.channel || video.channel === f.channel)
    && (!f.tag || video.tags.some((t) => t.toLowerCase() === f.tag));
}

/**
 * @param {Filters} f
 * @returns {{advanced: number, total: number}} number of active filters
 */
export function countActiveFilters(f) {
  const advanced = ADVANCED_KEYS.filter((k) => f[k] !== "").length;
  const basic = Number(Boolean(f.query)) + Number(f.lengthFrom > 0 || f.lengthTo < SLIDER_MAX) + Number(Boolean(f.topic));
  return { advanced, total: advanced + basic };
}
