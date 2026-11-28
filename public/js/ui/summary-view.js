/** Results header: playlist title, meta line, total runtime clock and the timeline strip. */

import { formatClock, integer, sum } from "../core/format.js";
import { state } from "../state.js";
import { $, escapeHtml } from "./dom.js";
import { revealVideo } from "./table-view.js";

/** Render title and meta line. Call once per dataset. */
export function renderHeader() {
  const { playlist, source, videos } = state.dataset;
  const unavailable = playlist.total - videos.length;
  const parts = [
    playlist.channel && escapeHtml(playlist.channel),
    `${integer.format(videos.length)} videos`,
    unavailable > 0 && `<span class="muted">${unavailable} unavailable</span>`,
    source === "csv" && `<span class="pill">CSV</span>`,
  ].filter(Boolean);
  $("#plTitle").textContent = playlist.title || "Playlist";
  $("#plMeta").innerHTML = parts.join('<span class="sep">/</span>');
}

/** Render the runtime clock and the timeline for the current filter result. */
export function renderSummary() {
  const total = sum(state.filtered.map((v) => v.duration));
  const all = state.dataset.videos.length;
  $("#tcTotal").textContent = formatClock(total);
  $("#tcLabel").textContent = state.filtered.length === all
    ? `total runtime · ${integer.format(all)} videos`
    : `${integer.format(state.filtered.length)} of ${integer.format(all)} videos · filtered`;

  const visible = new Set(state.filtered.map((v) => v.n));
  $("#timeline").innerHTML = state.dataset.videos.map((v) =>
    `<i style="flex-grow:${v.duration}" class="${visible.has(v.n) ? "" : "off"}" data-n="${v.n}"
        data-tip="<b>${v.n}. ${formatClock(v.duration)}</b> ${escapeHtml(escapeHtml(v.title))}"></i>`).join("");
}

export function initSummaryView() {
  $("#timeline").addEventListener("click", (event) => {
    const n = Number(event.target.dataset.n);
    if (n) revealVideo(n);
  });
}
