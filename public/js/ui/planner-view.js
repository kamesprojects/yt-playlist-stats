/** Viewing planner: controls, result figures, calendar heatmap and day-by-day schedule. */

import { computePlan, weekdayIndex } from "../core/plan.js";
import { decimal, formatClock, formatDate, formatDateLong, formatMinutes, formatSpeed, fromIsoDate, integer, sum, toIsoDate } from "../core/format.js";
import { notify, state } from "../state.js";
import { $, $$, escapeHtml } from "./dom.js";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const SLIDER = { minutes: { min: 5, max: 300, step: 5 }, videos: { min: 1, max: 20, step: 1 } };
const MAX_SCHEDULE_ROWS = 400;
const MAX_CALENDAR_WEEKS = 160;
const DAY_MS = 86_400_000;

const budgetKey = () => (state.plan.mode === "minutes" ? "minutesPerDay" : "videosPerDay");

/** Toggle chips for a Set of indices. */
const chips = (labels, selected, attr) =>
  labels.map((label, i) => `<button data-${attr}="${i}" class="${selected.has(i) ? "on" : ""}" aria-pressed="${selected.has(i)}">${label}</button>`).join("");

/** Bring all controls in line with state.plan. */
function syncControls() {
  const { plan } = state;
  const slider = $("#planAmount");
  Object.assign(slider, SLIDER[plan.mode]);
  slider.value = plan[budgetKey()];
  $("#planAmountNum").value = plan[budgetKey()];
  $$("#planMode button").forEach((b) => b.classList.toggle("on", b.dataset.mode === plan.mode));
  $("#planSpeed").value = plan.speed;
  $("#planSpeedOut").textContent = formatSpeed(plan.speed);
  $("#planDays").innerHTML = chips(WEEKDAYS, plan.weekdays, "day");
  $("#planMonths").innerHTML = chips(MONTHS, plan.months, "month");
  $("#planStart").value = toIsoDate(plan.start);
  $("#planFiltered").checked = plan.onlyFiltered;
}

/** Calendar heatmap (weeks as columns, Monday on top) as an SVG string. */
function calendarSvg(plan) {
  const cell = 12, gap = 3, top = 16, left = 22, step = cell + gap;
  const firstMonday = new Date(plan.start.getFullYear(), plan.start.getMonth(), plan.start.getDate() - weekdayIndex(plan.start));
  const weeks = Math.min(Math.ceil(((plan.end - firstMonday) / DAY_MS + 1) / 7), MAX_CALENDAR_WEEKS);
  const byDate = new Map(plan.days.map((day, i) => [toIsoDate(day.date), { ...day, index: i + 1 }]));
  const busiest = Math.max(...plan.days.map((d) => d.seconds));
  const parts = [];
  let labelledMonth = -1;
  let labelledWeek = -Infinity;

  for (let week = 0; week < weeks; week++) {
    const sunday = new Date(firstMonday.getFullYear(), firstMonday.getMonth(), firstMonday.getDate() + week * 7 + 6);
    if (sunday.getMonth() !== labelledMonth && week - labelledWeek >= 3) {
      labelledMonth = sunday.getMonth();
      const year = labelledWeek < 0 || labelledMonth === 0 ? ` ${String(sunday.getFullYear()).slice(2)}` : "";
      parts.push(`<text x="${left + week * step}" y="10">${MONTHS[labelledMonth]}${year}</text>`);
      labelledWeek = week;
    }
    for (let weekday = 0; weekday < 7; weekday++) {
      const date = new Date(firstMonday.getFullYear(), firstMonday.getMonth(), firstMonday.getDate() + week * 7 + weekday);
      const x = left + week * step, y = top + weekday * step;
      const day = byDate.get(toIsoDate(date));
      if (day) {
        const opacity = (0.35 + 0.65 * (day.seconds / busiest)).toFixed(2);
        parts.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2" fill="var(--accent)" fill-opacity="${opacity}"
          data-tip="<b>Day ${day.index}</b> · ${formatDate(date)}<br>${day.videos.length} videos · ${formatClock(day.seconds)}"/>`);
        continue;
      }
      const outside = date < plan.start || date > plan.end;
      const allowed = state.plan.weekdays.has(weekday) && state.plan.months.has(date.getMonth());
      const fill = outside ? "transparent" : allowed ? "var(--surface-2)" : "var(--line)";
      parts.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2" fill="${fill}"${outside ? ' stroke="var(--line)" stroke-width="0.5"' : ""}/>`);
    }
  }
  ["Mo", "We", "Fr", "Su"].forEach((label, i) => parts.push(`<text x="0" y="${top + i * 2 * step + 10}">${label}</text>`));
  const width = left + weeks * step, height = top + 7 * step;
  return `<svg class="calendar" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${parts.join("")}</svg>`;
}

/** Recompute the plan, store per-video plan days for the table/CSV, and render the planner. */
export function renderPlanner() {
  const videos = [...(state.plan.onlyFiltered ? state.filtered : state.dataset.videos)].sort((a, b) => a.n - b.n);
  const plan = computePlan(videos, state.plan);
  state.planByVideo.clear();

  if ("error" in plan) {
    $("#planEnd").textContent = "—";
    $("#planHint").textContent = "";
    $("#planStats").innerHTML = `<div><dd class="err">${escapeHtml(plan.error)}</dd></div>`;
    $("#planCalendar").innerHTML = "";
    $("#planList").innerHTML = "";
    return;
  }

  plan.days.forEach((day, i) => day.videos.forEach((v) => state.planByVideo.set(v.n, { day: i + 1, date: day.date })));
  const calendarDays = Math.round((plan.end - plan.start) / DAY_MS) + 1;
  const fullRuntime = sum(videos.map((v) => v.duration));
  const overBudget = state.plan.mode === "minutes"
    ? plan.days.filter((d) => d.seconds > state.plan.minutesPerDay * 60 + 1).length
    : 0;

  $("#planEnd").textContent = formatDateLong(plan.end);
  $("#planHint").textContent = `${plan.days.length} days · until ${formatDate(plan.end)}`;
  $("#planStats").innerHTML = [
    ["Viewing days", integer.format(plan.days.length)],
    ["Calendar days", integer.format(calendarDays)],
    ["Weeks", decimal.format(calendarDays / 7)],
    ["Months", decimal.format(calendarDays / 30.44)],
    [`Watch time at ${formatSpeed(state.plan.speed)}`, formatClock(plan.watchSeconds)],
    ["Time saved", state.plan.speed > 1 ? formatClock(fullRuntime - plan.watchSeconds) : "—"],
    ["Average per day", formatMinutes(plan.watchSeconds / plan.days.length / 60)],
    ["Videos per day", decimal.format(videos.length / plan.days.length)],
    ...(overBudget ? [["Days over budget", String(overBudget)]] : []),
  ].map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("");

  $("#planCalendar").innerHTML = calendarSvg(plan);
  const rows = plan.days.slice(0, MAX_SCHEDULE_ROWS).map((day, i) => `
    <li><span class="d">${i + 1}</span><span class="d dt">${formatDate(day.date)}</span>
      <span class="vids">${day.videos.map((v) => `<span title="${escapeHtml(v.title)}">${v.n}. ${escapeHtml(v.title)}</span>`).join("")}</span>
      <span class="t">${formatClock(day.seconds)}</span></li>`);
  if (plan.days.length > MAX_SCHEDULE_ROWS) {
    rows.push(`<li><span></span><span></span><span class="muted">… ${plan.days.length - MAX_SCHEDULE_ROWS} more days in the CSV export</span><span></span></li>`);
  }
  $("#planList").innerHTML = rows.join("");
}

/** Toggle membership of `value` in `set`. */
const toggle = (set, value) => (set.has(value) ? set.delete(value) : set.add(value));

export function initPlannerView() {
  syncControls();
  const changed = () => { syncControls(); notify("plan"); };

  $("#planMode").addEventListener("click", (event) => {
    if (!event.target.dataset.mode) return;
    state.plan.mode = event.target.dataset.mode;
    changed();
  });
  $("#planAmount").addEventListener("input", (event) => { state.plan[budgetKey()] = Number(event.target.value); changed(); });
  $("#planAmountNum").addEventListener("change", (event) => {
    state.plan[budgetKey()] = Math.max(1, Math.round(Number(event.target.value) || 1));
    changed();
  });
  $("#planSpeed").addEventListener("input", (event) => { state.plan.speed = Number(event.target.value); changed(); });
  $("#planDays").addEventListener("click", (event) => {
    if (event.target.dataset.day == null) return;
    toggle(state.plan.weekdays, Number(event.target.dataset.day));
    changed();
  });
  $("#planMonths").addEventListener("click", (event) => {
    if (event.target.dataset.month == null) return;
    toggle(state.plan.months, Number(event.target.dataset.month));
    changed();
  });
  $("#planStart").addEventListener("change", (event) => {
    if (!event.target.value) return;
    state.plan.start = fromIsoDate(event.target.value);
    changed();
  });
  $("#planFiltered").addEventListener("change", (event) => { state.plan.onlyFiltered = event.target.checked; changed(); });
}
