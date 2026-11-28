/** Statistic tiles. Each tile is declared once in STAT_TILES; the view panel lists the same config. */

import { compact, decimal, formatClock, formatDate, formatHuman, integer, median, sum } from "../core/format.js";
import { state } from "../state.js";
import { $, escapeHtml } from "./dom.js";

/**
 * @typedef {import("../core/model.js").Video} Video
 * @typedef {{key: string, label: string, needs?: keyof import("../core/model.js").Capabilities,
 *            compute: (videos: Video[]) => {value: string, note?: string}}} StatTile
 */

const durations = (videos) => videos.map((v) => v.duration);
const share = (count, videos) => ({ value: integer.format(count), note: `${Math.round((count / videos.length) * 100)} %` });
const extreme = (videos, better) => {
  const video = videos.reduce((best, v) => (better(v.duration, best.duration) ? v : best));
  return { value: formatClock(video.duration), note: video.title };
};

/** @type {StatTile[]} */
export const STAT_TILES = [
  { key: "count", label: "Videos", compute: (vs) => ({ value: integer.format(vs.length), note: vs.length < state.dataset.videos.length ? `of ${integer.format(state.dataset.videos.length)}` : "all" }) },
  { key: "total", label: "Total runtime", compute: (vs) => ({ value: formatClock(sum(durations(vs))), note: formatHuman(sum(durations(vs))) }) },
  { key: "average", label: "Average length", compute: (vs) => ({ value: formatClock(sum(durations(vs)) / vs.length) }) },
  { key: "median", label: "Median length", compute: (vs) => ({ value: formatClock(median(durations(vs))) }) },
  { key: "longest", label: "Longest", compute: (vs) => extreme(vs, (a, b) => a > b) },
  { key: "shortest", label: "Shortest", compute: (vs) => extreme(vs, (a, b) => a < b) },
  { key: "speed15", label: "At 1.5× speed", compute: (vs) => ({ value: formatClock(sum(durations(vs)) / 1.5) }) },
  { key: "speed2", label: "At 2× speed", compute: (vs) => ({ value: formatClock(sum(durations(vs)) / 2) }) },
  {
    key: "views", label: "Views", needs: "views", compute: (vs) => {
      const views = vs.map((v) => v.views ?? 0);
      return { value: compact.format(sum(views)), note: `avg ${compact.format(sum(views) / vs.length)} · median ${compact.format(median(views))}` };
    },
  },
  {
    key: "likes", label: "Likes", needs: "likes", compute: (vs) => {
      const rated = vs.filter((v) => v.likes != null);
      const likes = sum(rated.map((v) => v.likes));
      const views = sum(rated.map((v) => v.views ?? 0));
      return { value: compact.format(likes), note: views ? `${decimal.format((likes / views) * 1000)} per 1k views` : "" };
    },
  },
  { key: "comments", label: "Comments", needs: "comments", compute: (vs) => ({ value: compact.format(sum(vs.map((v) => v.comments ?? 0))), note: `avg ${integer.format(Math.round(sum(vs.map((v) => v.comments ?? 0)) / vs.length))}` }) },
  {
    key: "period", label: "Period", needs: "date", compute: (vs) => {
      const dates = vs.map((v) => v.uploaded).filter(Boolean).sort((a, b) => a - b);
      if (!dates.length) return { value: "—" };
      const years = (dates.at(-1) - dates[0]) / 31_557_600_000;
      return { value: `${dates[0].getFullYear()}–${dates.at(-1).getFullYear()}`, note: `${decimal.format(years)} years · latest ${formatDate(dates.at(-1))}` };
    },
  },
  { key: "chapters", label: "With chapters", needs: "chapters", compute: (vs) => share(vs.filter((v) => v.chapterCount > 0).length, vs) },
  { key: "hd", label: "In HD", needs: "hd", compute: (vs) => share(vs.filter((v) => v.hd).length, vs) },
  { key: "captions", label: "With captions", needs: "captions", compute: (vs) => share(vs.filter((v) => v.captions).length, vs) },
];

export function renderStats() {
  const videos = state.filtered;
  if (!videos.length) {
    $("#stats").innerHTML = `<div class="tile"><div class="k">No videos match the filters.</div></div>`;
    return;
  }
  $("#stats").innerHTML = STAT_TILES
    .filter((tile) => (!tile.needs || state.caps[tile.needs]) && state.view.stats.has(tile.key))
    .map((tile) => {
      const { value, note } = tile.compute(videos);
      return `<div class="tile"><div class="k">${tile.label}</div><div class="v">${escapeHtml(value)}</div>${note ? `<div class="s" title="${escapeHtml(note)}">${escapeHtml(note)}</div>` : ""}</div>`;
    }).join("");
}
