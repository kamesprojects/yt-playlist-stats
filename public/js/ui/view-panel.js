/** "View" popover: toggles for sections, stat tiles, charts and table columns. Built from the views' configs. */

import { notify, state } from "../state.js";
import { CHARTS } from "./charts-view.js";
import { $, escapeHtml } from "./dom.js";
import { STAT_TILES } from "./stats-view.js";
import { COLUMNS } from "./table-view.js";

const SECTIONS = [["timeline", "Timeline"], ["stats", "Statistics"], ["planner", "Viewing plan"], ["charts", "Charts"], ["table", "Video table"]];

const available = (item) => !item.needs || state.caps[item.needs];

const checkbox = (group, key, label, checked) =>
  `<label class="check"><input type="checkbox" data-g="${group}" data-k="${key}" ${checked ? "checked" : ""}> ${escapeHtml(label)}</label>`;

/** Rebuild the panel content (capabilities differ per dataset). */
export function renderViewPanel() {
  const { view } = state;
  $("#viewPanel").innerHTML = [
    "<h5>SECTIONS</h5>", ...SECTIONS.map(([key, label]) => checkbox("sections", key, label, view.sections[key])),
    "<h5>STATISTICS</h5>", ...STAT_TILES.filter(available).map((t) => checkbox("stats", t.key, t.label, view.stats.has(t.key))),
    "<h5>CHARTS</h5>", ...CHARTS.filter(available).map((c) => checkbox("charts", c.key, c.label, view.charts.has(c.key))),
    "<h5>TABLE COLUMNS</h5>", ...COLUMNS.filter((c) => available(c) && !c.fixed).map((c) => checkbox("columns", c.key, c.label, view.columns.has(c.key))),
  ].join("");
}

function setOpen(open) {
  $("#viewPanel").hidden = !open;
  $("#viewBtn").setAttribute("aria-expanded", String(open));
}

export function initViewPanel() {
  $("#viewBtn").addEventListener("click", (event) => {
    event.stopPropagation();
    setOpen($("#viewPanel").hidden);
  });
  $("#viewPanel").addEventListener("change", (event) => {
    const { g: group, k: key } = event.target.dataset;
    if (group === "sections") state.view.sections[key] = event.target.checked;
    else if (event.target.checked) state.view[group].add(key);
    else state.view[group].delete(key);
    notify("view");
  });
  document.addEventListener("click", (event) => { if (!event.target.closest(".pop")) setOpen(false); });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") setOpen(false); });
}
