/**
 * Selection banner above the video table: totals for the videos ticked in the select column, plus clear
 * and export actions. It sticks below the top bar (and the filters, where those stick) while scrolling.
 */

import { datasetToCsv } from "../core/csv.js";
import { formatClock, formatSpeed, integer, sum } from "../core/format.js";
import { notify, state } from "../state.js";
import { $, downloadText, safeFileName } from "./dom.js";
import { sortVideos, watchedSecondsOf } from "./table-view.js";

/** @returns {import("../core/model.js").Video[]} selected videos in table order (also those hidden by filters) */
const selectedVideos = () => sortVideos(state.dataset.videos.filter((v) => state.selected.has(v.n)));

/** Sum of a numeric field, or null when no selected video has it. */
function total(videos, pick) {
  const values = videos.map(pick).filter((x) => x != null);
  return values.length ? sum(values) : null;
}

/** "3–7" for the plan days of the selected videos, "—" when none is planned. */
function planDays(videos) {
  const days = videos.map((v) => state.planByVideo.get(v.n)?.day).filter((d) => d != null);
  if (!days.length) return "—";
  const first = Math.min(...days), last = Math.max(...days);
  return first === last ? String(first) : `${first}–${last}`;
}

export function renderSelection() {
  const videos = state.dataset ? selectedVideos() : [];
  $("#selBar").hidden = !videos.length;
  if (!videos.length) return;

  const { caps } = state;
  const length = sum(videos.map((v) => v.duration));
  const left = length - sum(videos.map(watchedSecondsOf)); // a selected video can be partly watched
  // Watched videos cannot be selected, so the watched time covers the whole list shown in the table:
  // ticking "Watched" moves a video's time from Length to Watched.
  const seen = state.filtered.filter((v) => watchedSecondsOf(v) > 0);
  const watched = sum(seen.map(watchedSecondsOf));
  const hidden = videos.filter((v) => !state.filtered.includes(v)).length;
  const figures = [
    ["Selected", `${integer.format(videos.length)}${hidden ? `<small>${hidden} hidden by filters</small>` : ""}`],
    ["Length", `${formatClock(left)}${left < length ? `<small>of ${formatClock(length)}</small>` : ""}`],
    ["Watched", `${formatClock(watched)}${seen.length ? `<small>${integer.format(seen.length)} videos in the list</small>` : ""}`],
    ...(state.plan.speed !== 1 ? [[`Left at ${formatSpeed(state.plan.speed)}`, formatClock(left / state.plan.speed)]] : []),
    ...(caps.views ? [["Views", total(videos, (v) => v.views)]] : []),
    ...(caps.likes ? [["Likes", total(videos, (v) => v.likes)]] : []),
    ...(caps.comments ? [["Comments", total(videos, (v) => v.comments)]] : []),
    ["Plan days", planDays(videos)],
  ];
  $("#selStats").innerHTML = figures
    .map(([label, value]) => `<div><dt>${label}</dt><dd>${typeof value === "number" ? integer.format(value) : value ?? "—"}</dd></div>`)
    .join("");
}

/** Publish the heights of the sticky blocks above the table head as CSS variables (--top-h, --filters-h, --sel-h). */
function trackStickyOffsets() {
  const top = $(".top");
  const filters = $(".filters");
  const update = () => {
    const root = document.documentElement.style;
    root.setProperty("--top-h", `${top.offsetHeight}px`);
    const sticky = getComputedStyle(filters).position === "sticky";
    root.setProperty("--filters-h", `${sticky ? filters.offsetHeight : 0}px`);
    const banner = $("#selBar");
    root.setProperty("--sel-h", `${banner.hidden ? 0 : banner.offsetHeight}px`);
  };
  const observer = new ResizeObserver(update);
  observer.observe(top);
  observer.observe(filters);
  observer.observe($("#selBar"));
  window.addEventListener("resize", update);
}

export function initSelectionView() {
  trackStickyOffsets();

  $("#selClear").addEventListener("click", () => {
    state.selected.clear();
    notify("table");
  });
  $("#selExport").addEventListener("click", () => {
    const name = safeFileName(state.dataset.playlist.title ?? "playlist");
    downloadText(`${name} - selection.csv`, datasetToCsv(selectedVideos(), state.planByVideo, state.watchedByVideo), "text/csv;charset=utf-8");
  });
}
