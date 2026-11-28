/** Video table: select and watched checkboxes, sortable columns, paging, expandable rows with chapters and transcript. */

import { matchRanges, queryWords } from "../core/filters.js";
import { decimal, formatClock, formatDate, formatOffset, integer } from "../core/format.js";
import { displayTags } from "../core/model.js";
import { countWords, linkAt, toBlocks, toMarkdown, toPlainText } from "../core/transcript.js";
import { fetchTranscript } from "../services/api.js";
import { notify, state } from "../state.js";
import { $, downloadText, escapeHtml, highlightHtml, safeFileName } from "./dom.js";

/**
 * @typedef {import("../core/model.js").Video} Video
 * @typedef {{key: string, label: string, numeric?: boolean, fixed?: boolean,
 *            needs?: keyof import("../core/model.js").Capabilities,
 *            value: (v: Video) => string|number|null, display?: (v: Video) => string,
 *            html?: (v: Video) => string}} ColumnDef
 *   value = sort key (null sorts last); display = cell text (defaults to value); html = trusted cell markup
 */

const PAGE_SIZE = 100;
/** Leading columns that stay at the left edge while the table scrolls sideways. */
const STICKY_KEYS = ["select", "n", "watched"];
const MAX_TITLE_TAGS = 3;
const LOADING = "loading";
const LANGUAGES = [["orig", "Original"], ["en", "English"], ["sk", "Slovak (machine translation)"], ["cs", "Czech (machine translation)"], ["de", "German (machine translation)"]];
const optional = (format) => (value) => (value == null ? "" : format(value));

/**
 * @param {Video} video
 * @returns {number} watched seconds: ticked videos count in full (also outside the plan), others from the last plan run
 */
export const watchedSecondsOf = (video) =>
  (state.plan.watched.has(video.n) ? video.duration : Math.min(video.duration, state.watchedByVideo.get(video.n) ?? 0));

/** @param {Video} video @returns {number} watched share 0…1 */
const watchedShare = (video) => watchedSecondsOf(video) / video.duration;

/** Checkbox plus watched time; videos covered by the watched minutes show as ticked and locked. */
function watchedHtml(video) {
  const marked = state.plan.watched.has(video.n);
  const seen = watchedSecondsOf(video);
  const byMinutes = !marked && seen >= video.duration;
  const time = seen > 0 ? `<span class="muted">${formatClock(seen)}</span>` : "";
  return `<input type="checkbox" data-act="watched" data-n="${video.n}" aria-label="Watched" ${marked || byMinutes ? "checked" : ""}`
    + `${byMinutes ? ' disabled title="Covered by the watched minutes in the viewing plan"' : ""}>${time}`;
}

/** Length still to watch; once something is watched, the full length is shown below it. */
function lengthHtml(video) {
  const seen = watchedSecondsOf(video);
  const left = formatClock(video.duration - seen);
  return seen > 0 ? `${left}<span class="of">of ${formatClock(video.duration)}</span>` : left;
}

/** @param {Video} video @returns {boolean} fully watched, so it cannot be selected to watch */
const isWatched = (video) => watchedSecondsOf(video) >= video.duration;

/** Checkbox that adds a video to the selection banner; disabled for watched videos. */
const selectHtml = (video) => (isWatched(video)
  ? `<input type="checkbox" aria-label="Select" disabled title="Already watched">`
  : `<input type="checkbox" data-act="select" data-n="${video.n}" aria-label="Select" ${state.selected.has(video.n) ? "checked" : ""}>`);

/** Drop selected videos that are now watched (ticked or covered by the watched minutes). */
export function pruneWatchedSelection() {
  for (const video of state.dataset.videos) if (state.selected.has(video.n) && isWatched(video)) state.selected.delete(video.n);
}

/** @type {ColumnDef[]} */
export const COLUMNS = [
  { key: "select", label: "Select", fixed: true, value: (v) => Number(state.selected.has(v.n)), html: selectHtml },
  { key: "n", label: "#", numeric: true, value: (v) => v.n },
  { key: "watched", label: "Watched", numeric: true, value: watchedShare, html: watchedHtml },
  { key: "title", label: "Title", fixed: true, value: (v) => v.title.toLowerCase() },
  {
    key: "link", label: "YouTube", value: (v) => v.url,
    html: (v) => (v.url ? `<a href="${escapeHtml(v.url)}" target="_blank" rel="noopener">Watch</a>` : ""),
  },
  { key: "channel", label: "Channel", needs: "channels", value: (v) => v.channel ?? "" },
  { key: "topic", label: "Topic", needs: "topic", value: (v) => v.topic ?? "" },
  { key: "duration", label: "Length", numeric: true, value: (v) => v.duration - watchedSecondsOf(v), html: lengthHtml },
  { key: "date", label: "Uploaded", numeric: true, needs: "date", value: (v) => v.uploaded?.getTime() ?? null, display: (v) => formatDate(v.uploaded) },
  { key: "views", label: "Views", numeric: true, needs: "views", value: (v) => v.views, display: (v) => optional(integer.format)(v.views) },
  { key: "likes", label: "Likes", numeric: true, needs: "likes", value: (v) => v.likes, display: (v) => optional(integer.format)(v.likes) },
  { key: "comments", label: "Comments", numeric: true, needs: "comments", value: (v) => v.comments, display: (v) => optional(integer.format)(v.comments) },
  { key: "likesPer1k", label: "Likes/1k", numeric: true, needs: "likes", value: (v) => v.likesPer1k, display: (v) => optional(decimal.format)(v.likesPer1k) },
  { key: "viewsPerDay", label: "Views/day", numeric: true, needs: "date", value: (v) => v.viewsPerDay, display: (v) => optional((x) => integer.format(Math.round(x)))(v.viewsPerDay) },
  { key: "chapters", label: "Chapters", numeric: true, needs: "chapters", value: (v) => v.chapterCount, display: (v) => v.chapterCount ?? "" },
  { key: "hd", label: "HD", needs: "hd", value: (v) => Number(Boolean(v.hd)), display: (v) => (v.hd ? "HD" : "SD") },
  { key: "captions", label: "Captions", needs: "captions", value: (v) => Number(Boolean(v.captions)), display: (v) => v.transcript ?? (v.captions ? "yes" : "no") },
  {
    key: "planDay", label: "Plan day", numeric: true,
    value: (v) => state.planByVideo.get(v.n)?.day ?? null,
    display: (v) => { const p = state.planByVideo.get(v.n); return p ? `${p.day} · ${formatDate(p.date)}` : ""; },
  },
];

const isAvailable = (column) => !column.needs || state.caps[column.needs];
const visibleColumns = () => COLUMNS.filter((c) => isAvailable(c) && (c.fixed || state.view.columns.has(c.key)));

/** @param {Video[]} videos @returns {Video[]} sorted copy by state.sort; nulls last, ties by playlist order */
export function sortVideos(videos) {
  const column = COLUMNS.find((c) => c.key === state.sort.key);
  return [...videos].sort((a, b) => {
    const x = column.value(a), y = column.value(b);
    if (x === y || (x == null && y == null)) return a.n - b.n;
    if (x == null) return 1;
    if (y == null) return -1;
    return (x < y ? -1 : 1) * state.sort.direction;
  });
}

const transcriptKey = (video) => `${video.id}|${state.transcriptLang.get(video.n) ?? "orig"}`;

/** @param {Video} video @returns {string} HTML of the chapters column */
function chaptersHtml(video) {
  if (!video.chapters.length) {
    const note = video.chapterCount ? `${video.chapterCount} chapters (details are not in the CSV)` : "No chapters.";
    return `<h4>Chapters</h4><p class="tr-info">${note}</p>`;
  }
  const items = video.chapters.map((c) =>
    `<li><a href="${escapeHtml(linkAt(video.url, c.t))}" target="_blank" rel="noopener"><span class="mono">${formatOffset(c.t)}</span><span>${escapeHtml(c.title)}</span></a></li>`);
  return `<h4>Chapters (${video.chapters.length})</h4><ul class="chapters">${items.join("")}</ul>`;
}

/** @param {Video} video @returns {string} HTML of the transcript column */
function transcriptHtml(video) {
  if (!video.id) return `<h4>Transcript</h4><p class="tr-info">The video URL is missing, so the transcript cannot be loaded.</p>`;
  const lang = state.transcriptLang.get(video.n) ?? "orig";
  const entry = state.transcripts.get(transcriptKey(video));
  const ready = entry?.segments?.length > 0;

  const languageSelect = `<select data-act="lang" data-n="${video.n}">${LANGUAGES.map(([code, label]) =>
    `<option value="${code}" ${code === lang ? "selected" : ""}>${label}</option>`).join("")}</select>`;
  const actions = ready
    ? `<button class="btn ghost" data-act="md" data-n="${video.n}">Download .md</button>
       <button class="btn ghost" data-act="copy" data-n="${video.n}">Copy</button>
       <span class="tr-info">${escapeHtml(entry.lang)} · ${entry.auto ? "automatic" : "manual"} · ${integer.format(countWords(entry))} words</span>`
    : `<button class="btn" data-act="load" data-n="${video.n}" ${entry === LOADING ? "disabled" : ""}>${entry === LOADING ? "Loading…" : "Load transcript"}</button>`;

  let body = "";
  if (entry?.error) body = `<p class="err">${escapeHtml(entry.error)}</p>`;
  else if (entry && entry !== LOADING && !ready) body = `<p class="tr-info">No transcript is available in this language.</p>`;
  else if (ready) {
    body = `<div class="tr-text">${toBlocks(entry.segments, video.chapters).map((b) => ("heading" in b
      ? `<h4>${escapeHtml(b.heading)}</h4>`
      : `<p><a href="${escapeHtml(linkAt(video.url, b.t))}" target="_blank" rel="noopener">${formatOffset(b.t)}</a>${escapeHtml(b.text)}</p>`)).join("")}</div>`;
  }
  return `<h4>Transcript</h4><div class="tr-bar">${languageSelect}${actions}</div>${body}`;
}

/** @param {ColumnDef[]} columns visible columns @returns {(c: ColumnDef) => string} extra cell classes */
function stickyClasses(columns) {
  const leading = [];
  for (const c of columns) {
    if (!STICKY_KEYS.includes(c.key)) break;
    leading.push(c.key);
  }
  return (c) => {
    const i = leading.indexOf(c.key);
    return i < 0 ? "" : ` stick stick-${i}${i === leading.length - 1 ? " stick-last" : ""}`;
  };
}

/**
 * Lay out the sticky parts from the real table: left offsets of the sticky columns (widths of the header
 * cells before them), and the floating head's column widths, height and sideways scroll.
 */
function placeStickyColumns() {
  const table = $("#videoTable");
  const float = $("#theadFloat table");
  const cells = [...table.tHead.rows[0].cells];
  let left = 0;
  cells.filter((th) => th.classList.contains("stick")).forEach((th, i) => {
    for (const t of [table, float]) t.style.setProperty(`--stick-${i}`, `${left}px`);
    left += th.offsetWidth;
  });
  float.style.width = `${table.offsetWidth}px`;
  [...float.tHead.rows[0].cells].forEach((th, i) => { th.style.width = `${cells[i].offsetWidth}px`; });
  document.documentElement.style.setProperty("--thead-h", `${table.tHead.offsetHeight}px`);
  syncFloatScroll();
}

/** Keep the floating head scrolled sideways like the table. */
const syncFloatScroll = () => { $("#theadFloat").scrollLeft = $("#tableWrap").scrollLeft; };

export function renderTable() {
  const columns = visibleColumns();
  const stick = stickyClasses(columns);
  const rows = sortVideos(state.filtered);
  const shown = rows.slice(0, state.page * PAGE_SIZE);
  const words = queryWords(state.filters.query);
  const marked = (text) => highlightHtml(text, matchRanges(text, words));

  $("#tableHint").textContent = `${integer.format(rows.length)} videos`;
  const selectable = rows.filter((v) => !isWatched(v));
  const visible = selectable.filter((v) => state.selected.has(v.n)).length;
  const head = `<tr>${columns.map((c) => {
    if (c.key === "select") {
      const all = selectable.length > 0 && visible === selectable.length;
      return `<th class="select${stick(c)}"><input type="checkbox" data-act="selectAll" aria-label="Select all shown videos" ${all ? "checked" : ""}></th>`;
    }
    const sorted = state.sort.key === c.key ? ` sorted${state.sort.direction > 0 ? " asc" : ""}` : "";
    return `<th data-k="${c.key}" class="${c.numeric ? "num" : ""}${sorted}${stick(c)}">${c.label}</th>`;
  }).join("")}</tr>`;
  // The real head only sets the column widths (it is invisible); the floating copy is the one people use.
  $("#videoTable thead").innerHTML = head.replace(/<input[^>]*>/, "");
  $("#theadFloat thead").innerHTML = head;
  const selectAll = $('#theadFloat input[data-act="selectAll"]');
  selectAll.indeterminate = visible > 0 && visible < selectable.length;
  selectAll.disabled = !selectable.length;

  $("#videoTable tbody").innerHTML = shown.map((video) => {
    const cells = columns.map((c) => {
      if (c.key === "title") {
        const shownTags = state.caps.tags ? displayTags(video, MAX_TITLE_TAGS) : [];
        const tags = shownTags.length ? `<div class="tag">${marked(shownTags.join(" · "))}</div>` : "";
        return `<td class="title"><a href="${escapeHtml(video.url)}" target="_blank" rel="noopener">${marked(video.title)}</a>${tags}</td>`;
      }
      if (c.html) return `<td class="${c.key}${c.numeric ? " num" : ""}${stick(c)}">${c.html(video)}</td>`;
      return `<td class="${c.numeric ? "num" : ""}${stick(c)}">${escapeHtml((c.display ?? c.value)(video))}</td>`;
    }).join("");
    const open = state.expanded.has(video.n);
    const detail = open
      ? `<tr class="detail"><td colspan="${columns.length}"><div class="detail-grid"><div>${chaptersHtml(video)}</div><div>${transcriptHtml(video)}</div></div></td></tr>`
      : "";
    const done = watchedShare(video) >= 1 ? " done" : "";
    const selected = state.selected.has(video.n) ? " sel" : "";
    return `<tr class="row${open ? " open" : ""}${done}${selected}" data-n="${video.n}">${cells}</tr>${detail}`;
  }).join("") || `<tr><td colspan="${columns.length}" class="muted empty">No videos match the filters.</td></tr>`;

  placeStickyColumns();
  $("#moreBtn").hidden = shown.length >= rows.length;
  $("#moreBtn").textContent = `Show more (${integer.format(rows.length - shown.length)})`;
}

/** Scroll to a video's row and expand it (used by the timeline and the scatter chart). @param {number} n */
export function revealVideo(n) {
  const index = sortVideos(state.filtered).findIndex((v) => v.n === n);
  if (index < 0) return;
  state.view.sections.table = true;
  state.page = Math.max(state.page, Math.ceil((index + 1) / PAGE_SIZE));
  state.expanded.add(n);
  $("#secTable").open = true;
  notify("view");
  $(`tr.row[data-n="${n}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
}

/** Load the transcript for the selected language into the cache and re-render. @param {Video} video */
async function loadTranscript(video) {
  const key = transcriptKey(video);
  state.transcripts.set(key, LOADING);
  renderTable();
  try {
    state.transcripts.set(key, await fetchTranscript(video.id, state.transcriptLang.get(video.n) ?? "orig"));
  } catch (error) {
    state.transcripts.set(key, { error: error.message });
  }
  renderTable();
}

export function initTableView() {
  $("#theadFloat thead").addEventListener("change", (event) => {
    if (event.target.dataset.act !== "selectAll") return;
    const shown = state.filtered.filter((v) => !isWatched(v)).map((v) => v.n);
    if (event.target.checked) shown.forEach((n) => state.selected.add(n));
    else shown.forEach((n) => state.selected.delete(n));
    notify("table");
  });

  $("#theadFloat thead").addEventListener("click", (event) => {
    const key = event.target.closest("th")?.dataset.k;
    if (!key) return;
    if (state.sort.key === key) state.sort.direction *= -1;
    else {
      const column = COLUMNS.find((c) => c.key === key);
      state.sort = { key, direction: column.numeric && !["n", "planDay"].includes(key) ? -1 : 1 }; // big numbers first
    }
    notify("table");
  });

  $("#videoTable tbody").addEventListener("click", async (event) => {
    const action = event.target.closest("button[data-act]");
    if (action) {
      const video = state.dataset.videos.find((v) => v.n === Number(action.dataset.n));
      const transcript = state.transcripts.get(transcriptKey(video));
      if (action.dataset.act === "load") await loadTranscript(video);
      if (action.dataset.act === "md") {
        downloadText(`${String(video.n).padStart(3, "0")} - ${safeFileName(video.title)}.md`, toMarkdown(video, transcript), "text/markdown;charset=utf-8");
      }
      if (action.dataset.act === "copy") {
        await navigator.clipboard.writeText(toPlainText(toBlocks(transcript.segments, video.chapters)));
        action.textContent = "Copied";
      }
      return;
    }
    if (event.target.closest("a, select, input, .detail")) return;
    const row = event.target.closest("tr.row");
    if (!row) return;
    const n = Number(row.dataset.n);
    if (state.expanded.has(n)) state.expanded.delete(n);
    else state.expanded.add(n);
    notify("table");
  });

  $("#videoTable tbody").addEventListener("change", (event) => {
    if (event.target.dataset.act === "select") {
      const n = Number(event.target.dataset.n);
      if (event.target.checked) state.selected.add(n);
      else state.selected.delete(n);
      notify("table");
      return;
    }
    if (event.target.dataset.act === "watched") {
      const n = Number(event.target.dataset.n);
      if (event.target.checked) state.plan.watched.add(n);
      else state.plan.watched.delete(n);
      notify("plan");
      return;
    }
    if (event.target.dataset.act !== "lang") return;
    state.transcriptLang.set(Number(event.target.dataset.n), event.target.value);
    notify("table");
  });

  $("#moreBtn").addEventListener("click", () => { state.page += 1; notify("table"); });
  // Column widths change with the window, web fonts loading in and the section opening; follow them all.
  new ResizeObserver(placeStickyColumns).observe($("#videoTable"));
  $("#tableWrap").addEventListener("scroll", syncFloatScroll, { passive: true });
}
