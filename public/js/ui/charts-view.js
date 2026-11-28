/**
 * Charts rendered as inline SVG strings (no chart library). Colours come from CSS tokens,
 * so light and dark themes work automatically. Each chart is declared once in CHARTS.
 */

import { compact, formatClock, integer, sum } from "../core/format.js";
import { state } from "../state.js";
import { $, escapeHtml } from "./dom.js";
import { revealVideo } from "./table-view.js";

/**
 * @typedef {import("../core/model.js").Video} Video
 * @typedef {{label: string, value: number, tip: string}} Datum  tip = trusted HTML
 */

const WIDTH = 520;
const LENGTH_BUCKETS = [[0, 5], [5, 10], [10, 15], [15, 20], [20, 30], [30, 45], [45, 60], [60, Infinity]];

/** @param {number} max @param {number} count @returns {number[]} round tick values from 0 to max */
function niceTicks(max, count) {
  const raw = max / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= raw);
  return Array.from({ length: Math.floor(max / step + 1e-9) + 1 }, (_, i) => i * step);
}

/** Horizontal grid lines with y-axis labels. */
const gridLines = (ticks, y, left, label) => ticks.map((t) =>
  `<line class="grid" x1="${left}" x2="${WIDTH - 8}" y1="${y(t)}" y2="${y(t)}"/><text x="${left - 6}" y="${y(t) + 4}" text-anchor="end">${label(t)}</text>`).join("");

const baseline = (left, y) => `<line class="axis" x1="${left}" x2="${WIDTH - 8}" y1="${y}" y2="${y}"/>`;

/** @param {Datum[]} data @param {number} [height] @returns {string} SVG */
function verticalBars(data, height = 180) {
  const pad = { left: 36, top: 10, bottom: 28 };
  const max = Math.max(1, ...data.map((d) => d.value));
  const band = (WIDTH - pad.left - 8) / data.length;
  const y = (v) => pad.top + (height - pad.top - pad.bottom) * (1 - v / max);
  const labelEvery = Math.ceil(data.length / 12);
  const bars = data.map((d, i) => {
    const x = pad.left + i * band;
    const label = i % labelEvery === 0 ? `<text x="${x + band / 2}" y="${height - 10}" text-anchor="middle">${escapeHtml(d.label)}</text>` : "";
    return `<rect class="bar" x="${x + band * 0.12}" y="${y(d.value)}" width="${band * 0.76}" height="${height - pad.bottom - y(d.value)}" rx="1.5" data-tip="${escapeHtml(d.tip)}"/>${label}`;
  }).join("");
  return `<svg viewBox="0 0 ${WIDTH} ${height}">${gridLines(niceTicks(max, 4), y, pad.left, String)}${bars}${baseline(pad.left, height - pad.bottom)}</svg>`;
}

/** @param {Datum[]} data @param {(v: number) => string} format @returns {string} SVG */
function horizontalBars(data, format) {
  const row = 22, labelWidth = 210, max = Math.max(1, ...data.map((d) => d.value));
  const length = (v) => ((WIDTH - labelWidth - 70) * v) / max;
  const clip = (text) => (text.length > 30 ? `${text.slice(0, 29)}…` : text);
  const rows = data.map((d, i) => {
    const y = i * row + 4;
    return `<text x="${labelWidth - 8}" y="${y + 13}" text-anchor="end">${escapeHtml(clip(d.label))}</text>`
      + `<rect class="bar" x="${labelWidth}" y="${y + 2}" width="${Math.max(1, length(d.value))}" height="${row - 8}" rx="1.5" data-tip="${escapeHtml(d.tip)}"/>`
      + `<text x="${labelWidth + length(d.value) + 6}" y="${y + 13}">${format(d.value)}</text>`;
  }).join("");
  return `<svg viewBox="0 0 ${WIDTH} ${data.length * row + 6}">${rows}</svg>`;
}

/** Length (x, minutes) against views (y, log10). @param {Video[]} videos @returns {string} SVG */
function lengthViewsScatter(videos) {
  const points = videos.filter((v) => v.views > 0);
  if (points.length < 2) return `<p class="muted">Not enough data.</p>`;
  const height = 220, pad = { left: 44, top: 10, bottom: 30 };
  const maxMinutes = Math.max(...points.map((v) => v.duration / 60));
  const logs = points.map((v) => Math.log10(v.views));
  const low = Math.floor(Math.min(...logs)), high = Math.ceil(Math.max(...logs));
  const x = (minutes) => pad.left + ((WIDTH - pad.left - 8) * minutes) / maxMinutes;
  const y = (log) => pad.top + (height - pad.top - pad.bottom) * (1 - (log - low) / Math.max(1, high - low));
  const decades = Array.from({ length: high - low + 1 }, (_, i) => low + i);
  const xLabels = niceTicks(maxMinutes, 5).map((t) => `<text x="${x(t)}" y="${height - 10}" text-anchor="middle">${Math.round(t)}m</text>`).join("");
  const dots = points.map((v) => `<circle class="dot" cx="${x(v.duration / 60)}" cy="${y(Math.log10(v.views))}" r="4" data-n="${v.n}"
      data-tip="<b>${formatClock(v.duration)} · ${integer.format(v.views)}</b> ${escapeHtml(escapeHtml(v.title))}"/>`).join("");
  return `<svg viewBox="0 0 ${WIDTH} ${height}">${gridLines(decades, y, pad.left, (e) => compact.format(10 ** e))}${xLabels}${dots}${baseline(pad.left, height - pad.bottom)}</svg>`;
}

/** Running total of hours in playlist order. @param {Video[]} videos @returns {string} SVG */
function cumulativeLine(videos) {
  const height = 200, pad = { left: 40, top: 10, bottom: 28 };
  let running = 0;
  const hours = videos.map((v) => (running += v.duration) / 3600);
  const max = hours.at(-1);
  const x = (i) => pad.left + ((WIDTH - pad.left - 8) * i) / Math.max(1, hours.length - 1);
  const y = (h) => pad.top + (height - pad.top - pad.bottom) * (1 - h / max);
  const path = hours.map((h, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(h).toFixed(1)}`).join("");
  const every = Math.ceil(videos.length / 6);
  const xLabels = videos.map((_, i) => (i % every === 0 || i === videos.length - 1)
    ? `<text x="${x(i)}" y="${height - 10}" text-anchor="middle">${i + 1}</text>` : "").join("");
  const band = WIDTH / videos.length;
  const hover = videos.map((v, i) => `<rect x="${x(i) - band / 2}" y="${pad.top}" width="${band}" height="${height - pad.top - pad.bottom}" fill="transparent"
      data-tip="<b>${i + 1}. ${formatClock(hours[i] * 3600)}</b> ${escapeHtml(escapeHtml(v.title))}"/>`).join("");
  return `<svg viewBox="0 0 ${WIDTH} ${height}">${gridLines(niceTicks(max, 4), y, pad.left, (t) => `${Math.round(t)}h`)}<path class="line" d="${path}"/>${xLabels}${hover}${baseline(pad.left, height - pad.bottom)}</svg>`;
}

/** @param {Video[]} videos @returns {Datum[]} */
const lengthBuckets = (videos) => LENGTH_BUCKETS.map(([from, to]) => {
  const inside = videos.filter((v) => v.duration / 60 >= from && v.duration / 60 < to);
  const label = to === Infinity ? `${from}+` : `${from}–${to}`;
  return { label, value: inside.length, tip: `<b>${label} min</b> · ${inside.length} videos · ${formatClock(sum(inside.map((v) => v.duration)))}` };
});

/** @param {Video[]} videos @returns {Datum[]} one bar per year between first and last upload */
function uploadsPerYear(videos) {
  const years = new Map();
  for (const v of videos.filter((x) => x.uploaded)) {
    const year = v.uploaded.getFullYear();
    const entry = years.get(year) ?? { count: 0, seconds: 0, views: 0 };
    entry.count += 1;
    entry.seconds += v.duration;
    entry.views += v.views ?? 0;
    years.set(year, entry);
  }
  if (!years.size) return [];
  const first = Math.min(...years.keys()), last = Math.max(...years.keys());
  return Array.from({ length: last - first + 1 }, (_, i) => {
    const year = first + i;
    const e = years.get(year) ?? { count: 0, seconds: 0, views: 0 };
    const avgViews = e.count && state.caps.views ? ` · avg ${compact.format(e.views / e.count)} views` : "";
    return { label: String(year).slice(2), value: e.count, tip: `<b>${year}</b> · ${e.count} videos · ${formatClock(e.seconds)}${avgViews}` };
  });
}

/** @param {Video[]} videos @returns {Datum[]} minutes per topic, largest first */
function minutesPerTopic(videos) {
  const topics = new Map();
  for (const v of videos.filter((x) => x.topic)) {
    const e = topics.get(v.topic) ?? { count: 0, seconds: 0 };
    e.count += 1;
    e.seconds += v.duration;
    topics.set(v.topic, e);
  }
  return [...topics].sort((a, b) => b[1].seconds - a[1].seconds).map(([topic, e]) =>
    ({ label: topic, value: Math.round(e.seconds / 60), tip: `<b>${formatClock(e.seconds)}</b> · ${e.count} videos · ${escapeHtml(topic)}` }));
}

/**
 * @typedef {{key: string, label: string, note: string, needs?: keyof import("../core/model.js").Capabilities,
 *            render: (videos: Video[]) => string}} ChartDef  videos are in playlist order
 * @type {ChartDef[]}
 */
export const CHARTS = [
  { key: "lengths", label: "Length distribution", note: "videos", render: (vs) => verticalBars(lengthBuckets(vs)) },
  { key: "cumulative", label: "Cumulative runtime", note: "playlist order", render: cumulativeLine },
  { key: "years", label: "Uploads per year", note: "videos", needs: "date", render: (vs) => verticalBars(uploadsPerYear(vs)) },
  { key: "scatter", label: "Length × views", note: "log scale", needs: "views", render: lengthViewsScatter },
  {
    key: "top", label: "Top 10 by views", note: "", needs: "views",
    render: (vs) => horizontalBars([...vs].filter((v) => v.views != null).sort((a, b) => b.views - a.views).slice(0, 10)
      .map((v) => ({ label: v.title, value: v.views, tip: `<b>${integer.format(v.views)}</b> ${escapeHtml(v.title)}` })), (x) => compact.format(x)),
  },
  { key: "topics", label: "Runtime per topic", note: "minutes", needs: "topic", render: (vs) => horizontalBars(minutesPerTopic(vs), (x) => `${x}m`) },
];

export function renderCharts() {
  const videos = state.filtered;
  $("#charts").innerHTML = !videos.length ? "" : CHARTS
    .filter((chart) => (!chart.needs || state.caps[chart.needs]) && state.view.charts.has(chart.key))
    .map((chart) => `<div class="chart card"><h3>${chart.label}<small>${chart.note}</small></h3>${chart.render(videos)}</div>`)
    .join("");
}

export function initChartsView() {
  $("#charts").addEventListener("click", (event) => {
    const n = Number(event.target.dataset.n);
    if (n) revealVideo(n);
  });
}
