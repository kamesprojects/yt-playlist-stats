/** Filter bar: basic controls always visible, advanced controls generated from dataset capabilities. */

import { SLIDER_MAX, countActiveFilters, defaultFilters, minutesAtSlider } from "../core/filters.js";
import { formatMinutes, integer } from "../core/format.js";
import { notify, state } from "../state.js";
import { $, $$, escapeHtml } from "./dom.js";

const SEARCH_DEBOUNCE_MS = 150;
const MAX_TAG_OPTIONS = 80;

const yesNoOptions = (yes, no) => [["", "All"], ["yes", yes], ["no", no]];

const select = (key, label, options) => `
  <div class="fld"><span class="f-label">${label}</span>
    <select data-f="${key}">${options.map(([value, text]) => `<option value="${escapeHtml(value)}">${escapeHtml(text)}</option>`).join("")}</select>
  </div>`;

const range = (label, from, to, type = "number") => `
  <div class="fld"><span class="f-label">${label}</span>
    <div class="pair"><input type="${type}" min="0" placeholder="from" data-f="${from}"><span>–</span><input type="${type}" min="0" placeholder="to" data-f="${to}"></div>
  </div>`;

const single = (label, key, step = 1) => `
  <div class="fld"><span class="f-label">${label}</span><input type="number" min="0" step="${step}" data-f="${key}"></div>`;

/** @returns {string[]} distinct non-empty values of `pick`, sorted */
const distinct = (pick) => [...new Set(state.dataset.videos.map(pick).filter(Boolean))].sort((a, b) => a.localeCompare(b));

/** @returns {[string, number][]} tags used by at least two videos, most frequent first */
function frequentTags() {
  const counts = new Map();
  for (const video of state.dataset.videos) {
    for (const tag of new Set(video.tags.map((t) => t.toLowerCase()))) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, MAX_TAG_OPTIONS);
}

/** Rebuild all filter controls for a new dataset and reset filter state. */
export function renderFilterControls() {
  const { caps } = state;
  state.filters = defaultFilters();
  $("#fSearch").value = "";
  $$("#fLength input").forEach((input, i) => { input.max = SLIDER_MAX; input.value = i ? SLIDER_MAX : 0; });

  $("#fTopic").hidden = !caps.topic;
  $("#fTopic").innerHTML = [`<option value="">All topics</option>`, ...distinct((v) => v.topic).map((t) => `<option>${escapeHtml(t)}</option>`)].join("");

  $("#fAdvanced").innerHTML = [
    caps.date && range("Uploaded", "uploadedFrom", "uploadedTo", "date"),
    caps.views && range("Views", "viewsMin", "viewsMax"),
    caps.likes && caps.views && single("Likes per 1k views, at least", "likesPer1kMin", 0.5),
    caps.comments && single("Comments, at least", "commentsMin"),
    range("Position in playlist", "positionFrom", "positionTo"),
    caps.chapters && select("chapters", "Chapters", yesNoOptions("With chapters", "Without chapters")),
    caps.hd && select("hd", "Quality", yesNoOptions("HD", "SD")),
    caps.captions && select("captions", "Captions", yesNoOptions("Yes", "No")),
    caps.channels && select("channel", "Channel", [["", "All"], ...distinct((v) => v.channel).map((c) => [c, c])]),
    caps.tags && select("tag", "Tag", [["", "All"], ...frequentTags().map(([t, n]) => [t, `${t} (${n})`])]),
  ].filter(Boolean).join("");
  $("#fAdvanced").hidden = true;
  $("#advBtn").setAttribute("aria-expanded", "false");
  syncLengthSlider();
  syncBadges();
}

/** Mirror the dual length slider into state and its label. Keeps the handles ordered. */
function syncLengthSlider() {
  const [low, high] = $$("#fLength input");
  if (Number(low.value) > Number(high.value)) [low.value, high.value] = [high.value, low.value];
  state.filters.lengthFrom = Number(low.value);
  state.filters.lengthTo = Number(high.value);
  $("#fLength .fill").style.left = `${state.filters.lengthFrom}%`;
  $("#fLength .fill").style.right = `${SLIDER_MAX - state.filters.lengthTo}%`;
  $("#fLengthFrom").textContent = formatMinutes(minutesAtSlider(state.filters.lengthFrom, state.maxMinutes));
  $("#fLengthTo").textContent = formatMinutes(Math.min(minutesAtSlider(state.filters.lengthTo, state.maxMinutes), state.maxMinutes));
}

/** Update the search match count, the advanced-filter badge and the reset link. */
export function syncBadges() {
  const count = state.filtered.length;
  $("#fSearchCount").hidden = !state.filters.query;
  $("#fSearchCount").textContent = `${integer.format(count)} ${count === 1 ? "match" : "matches"}`;
  const active = countActiveFilters(state.filters);
  $("#advCount").hidden = !active.advanced;
  $("#advCount").textContent = active.advanced;
  $("#resetBtn").disabled = !active.total;
}

export function initFiltersView() {
  let debounce;
  $("#fSearch").addEventListener("input", (event) => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      state.filters.query = event.target.value.trim().toLowerCase();
      notify("filters");
    }, SEARCH_DEBOUNCE_MS);
  });
  $$("#fLength input").forEach((input) => input.addEventListener("input", () => { syncLengthSlider(); notify("filters"); }));
  $("#fTopic").addEventListener("change", (event) => { state.filters.topic = event.target.value; notify("filters"); });
  $("#fAdvanced").addEventListener("input", (event) => {
    state.filters[event.target.dataset.f] = event.target.value;
    notify("filters");
  });
  $("#advBtn").addEventListener("click", () => {
    const panel = $("#fAdvanced");
    panel.hidden = !panel.hidden;
    $("#advBtn").setAttribute("aria-expanded", String(!panel.hidden));
  });
  $("#resetBtn").addEventListener("click", () => { renderFilterControls(); notify("filters"); });
}
