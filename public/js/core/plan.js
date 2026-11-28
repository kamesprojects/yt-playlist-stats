/**
 * Viewing plan: distributes videos (in playlist order) over calendar days.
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
