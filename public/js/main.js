/**
 * Composition root: wires views to the state store and decides what re-renders per update scope.
 * Contains no business logic; see core/ for that.
 */

import { datasetToCsv } from "./core/csv.js";
import { matchesFilters } from "./core/filters.js";
import { detectCapabilities, normalizeDataset } from "./core/model.js";
import { notify, state, subscribe } from "./state.js";
import { renderCharts, initChartsView } from "./ui/charts-view.js";
import { $, downloadText, safeFileName } from "./ui/dom.js";
import { initDrawer } from "./ui/drawer.js";
import { initFiltersView, renderFilterControls, syncBadges } from "./ui/filters-view.js";
import { initPlannerView, renderPlanControls, renderPlanner } from "./ui/planner-view.js";
import { initSelectionView, renderSelection } from "./ui/selection-view.js";
import { initSourceView, showSource } from "./ui/source-view.js";
import { renderStats } from "./ui/stats-view.js";
import { initSummaryView, renderHeader, renderSummary } from "./ui/summary-view.js";
import { initTableView, renderTable, sortVideos } from "./ui/table-view.js";
import { initTheme } from "./ui/theme.js";
import { initTooltip } from "./ui/tooltip.js";
import { initViewPanel, renderViewPanel } from "./ui/view-panel.js";

/** @param {import("./core/model.js").RawDataset} raw */
function loadDataset(raw) {
  const dataset = normalizeDataset(raw);
  Object.assign(state, {
    dataset,
    caps: detectCapabilities(dataset.videos),
    maxMinutes: Math.max(...dataset.videos.map((v) => v.duration)) / 60,
    sort: { key: "n", direction: 1 },
    page: 1,
  });
  state.plan.watched = new Set(dataset.videos.filter((v) => v.watched).map((v) => v.n));
  state.plan.watchedMinutes = 0;
  state.expanded.clear();
  state.selected.clear();
  state.transcripts.clear();
  state.transcriptLang.clear();
  notify("dataset");
}

function closeDataset() {
  state.dataset = null;
  state.selected.clear();
  renderSelection();
  $("#results").hidden = true;
  $("#barActions").hidden = true;
  showSource();
}

function applySectionVisibility() {
  const { sections } = state.view;
  $("#timeline").hidden = !sections.timeline;
  $("#stats").hidden = !sections.stats;
  $("#secPlan").hidden = !sections.planner;
  $("#secCharts").hidden = !sections.charts;
  $("#secTable").hidden = !sections.table;
}

function renderAll() {
  applySectionVisibility();
  renderSummary();
  renderStats();
  renderPlanner(); // before the table: fills state.planByVideo and state.watchedByVideo
  renderCharts();
  renderTable();
  renderSelection();
}

subscribe((scope) => {
  if (!state.dataset) return;
  switch (scope) {
    case "dataset":
      $("#source").hidden = true;
      $("#results").hidden = false;
      $("#barActions").hidden = false;
      renderHeader();
      renderFilterControls();
      renderPlanControls();
      renderViewPanel();
      state.filtered = state.dataset.videos;
      renderAll();
      window.scrollTo(0, 0);
      break;
    case "filters":
      state.filtered = state.dataset.videos.filter((v) => matchesFilters(v, state.filters, state.maxMinutes));
      state.page = 1;
      syncBadges();
      renderAll();
      break;
    case "plan":
      renderPlanner();
      renderTable();
      renderSelection();
      break;
    case "view":
      renderViewPanel();
      renderAll();
      break;
    case "table":
      renderTable();
      renderSelection();
      break;
  }
});

initTheme();
initDrawer();
initTooltip();
initSourceView(loadDataset);
initSummaryView();
initFiltersView();
initPlannerView();
initChartsView();
initTableView();
initSelectionView();
initViewPanel();

$("#newBtn").addEventListener("click", closeDataset);
$("[data-home]").addEventListener("click", (event) => {
  if (!state.dataset) return;
  event.preventDefault();
  closeDataset();
});
$("#exportBtn").addEventListener("click", () => {
  const name = safeFileName(state.dataset.playlist.title ?? "playlist");
  downloadText(`${name}.csv`, datasetToCsv(sortVideos(state.filtered), state.planByVideo, state.watchedByVideo), "text/csv;charset=utf-8");
});
