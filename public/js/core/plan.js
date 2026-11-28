/**
 * Viewing plan: orders videos, applies viewing progress and distributes the rest over calendar days.
 * Pure functions: no DOM, no state.
 *
 * @typedef {Object} PlanOptions
 * @property {"minutes"|"videos"} mode   daily budget type
 * @property {number} minutesPerDay      used when mode = "minutes"
 * @property {number} videosPerDay       used when mode = "videos"
 * @property {number} speed              playback speed, e.g. 1.5
 * @property {Set<number>} weekdays      allowed days, 0 = Monday … 6 = Sunday
 * @property {Set<number>} months        allowed months, 0 = January … 11 = December
 * @property {Date} start                first possible day (local midnight)
 *
 * @typedef {{date: Date, videos: import("./model.js").Video[], seconds: number}} PlanDay
 *          seconds = watching time at the chosen speed
 * @typedef {{days: PlanDay[], start: Date, end: Date, watchSeconds: number}} Plan
 */

const MAX_CALENDAR_DAYS = 36_600; // 100 years

/**
 * Viewing orders. `value` is the sort key (null sorts last), `direction` 1 = ascending, -1 = descending,
 * `needs` names the capability the order depends on.
 * @type {Record<string, {value: (v: import("./model.js").Video) => number|null, direction: 1|-1,
 *                        needs?: keyof import("./model.js").Capabilities}>}
 */
export const PLAN_ORDERS = {
  playlist: { value: (v) => v.n, direction: 1 },
  shortest: { value: (v) => v.duration, direction: 1 },
  longest: { value: (v) => v.duration, direction: -1 },
  views: { value: (v) => v.views, direction: -1, needs: "views" },
  likes: { value: (v) => v.likes, direction: -1, needs: "likes" },
  likesPer1k: { value: (v) => v.likesPer1k, direction: -1, needs: "likes" },
  oldest: { value: (v) => v.uploaded?.getTime() ?? null, direction: 1, needs: "date" },
  newest: { value: (v) => v.uploaded?.getTime() ?? null, direction: -1, needs: "date" },
};

/**
 * @param {import("./model.js").Video[]} videos
 * @param {keyof typeof PLAN_ORDERS} order
 * @returns {import("./model.js").Video[]} sorted copy; missing values last, ties in playlist order
 */
export function orderVideos(videos, order) {
  const { value, direction } = PLAN_ORDERS[order];
  return [...videos].sort((a, b) => {
    const x = value(a), y = value(b);
    if (x === y || (x == null && y == null)) return a.n - b.n;
    if (x == null) return 1;
    if (y == null) return -1;
    return (x - y) * direction;
  });
}

/**
 * Viewing progress: videos marked as watched drop out, then `watchedMinutes` of video time (at 1×)
 * are consumed from the front of the remaining queue. A partly watched video stays with its rest.
 *
 * @param {import("./model.js").Video[]} videos in viewing order
 * @param {Set<number>} watched playlist positions marked as watched
 * @param {number} watchedMinutes minutes watched in addition to the marked videos
 * @returns {{remaining: import("./model.js").Video[], watchedSeconds: Map<number, number>}}
 *   remaining = videos still to watch, a partly watched one as a copy with its remaining duration;
 *   watchedSeconds = watched seconds per playlist position (only videos with progress)
 */
export function applyProgress(videos, watched, watchedMinutes) {
  let credit = watchedMinutes * 60;
  const remaining = [];
  const watchedSeconds = new Map();
  for (const video of videos) {
    if (watched.has(video.n)) {
      watchedSeconds.set(video.n, video.duration);
      continue;
    }
    const seen = Math.min(credit, video.duration);
    credit -= seen;
    if (seen > 0) watchedSeconds.set(video.n, seen);
    if (seen < video.duration) remaining.push(seen > 0 ? { ...video, duration: video.duration - seen } : video);
  }
  return { remaining, watchedSeconds };
}

/** @param {Date} date @returns {number} 0 = Monday … 6 = Sunday */
export const weekdayIndex = (date) => (date.getDay() + 6) % 7;

/**
 * Greedy scheduling. In "minutes" mode a day takes videos while they fit the budget;
 * a single video longer than the budget still gets a day of its own.
 *
 * @param {import("./model.js").Video[]} videos in viewing order
 * @param {PlanOptions} options
 * @returns {Plan|{error: string}}
 */
export function computePlan(videos, options) {
  if (!videos.length) return { error: "No videos to plan." };
  if (!options.weekdays.size || !options.months.size) return { error: "Select at least one weekday and one month." };

  const budget = options.minutesPerDay * 60;
  const days = [];
  let next = 0;
  for (let offset = 0; next < videos.length && offset < MAX_CALENDAR_DAYS; offset++) {
    const date = new Date(options.start.getFullYear(), options.start.getMonth(), options.start.getDate() + offset);
    if (!options.weekdays.has(weekdayIndex(date)) || !options.months.has(date.getMonth())) continue;

    const day = { date, videos: [], seconds: 0 };
    while (next < videos.length) {
      const seconds = videos[next].duration / options.speed;
      const full = options.mode === "videos"
        ? day.videos.length >= options.videosPerDay
        : day.videos.length > 0 && day.seconds + seconds > budget;
      if (full) break;
      day.videos.push(videos[next++]);
      day.seconds += seconds;
    }
    days.push(day);
  }

  if (next < videos.length) return { error: "The plan would take more than 100 years." };
  return {
    days,
    start: options.start,
    end: days.at(-1).date,
    watchSeconds: days.reduce((acc, d) => acc + d.seconds, 0),
  };
}
