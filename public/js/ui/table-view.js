/** Video table: sortable columns, paging, expandable rows with chapters and transcript. */

import { decimal, formatClock, formatDate, formatOffset, integer } from "../core/format.js";
import { countWords, linkAt, toBlocks, toMarkdown, toPlainText } from "../core/transcript.js";
import { fetchTranscript } from "../services/api.js";
import { notify, state } from "../state.js";
import { $, downloadText, escapeHtml, safeFileName } from "./dom.js";

/**
 * @typedef {import("../core/model.js").Video} Video
 * @typedef {{key: string, label: string, numeric?: boolean, fixed?: boolean,
 *            needs?: keyof import("../core/model.js").Capabilities,
 *            value: (v: Video) => string|number|null, display?: (v: Video) => string}} ColumnDef
 *   value = sort key (null sorts last); display = cell text (defaults to value)
 */

const PAGE_SIZE = 100;
const LOADING = "loading";
const LANGUAGES = [["orig", "Original"], ["en", "English"], ["sk", "Slovak (machine translation)"], ["cs", "Czech (machine translation)"], ["de", "German (machine translation)"]];
const optional = (format) => (value) => (value == null ? "" : format(value));

/** @type {ColumnDef[]} */
export const COLUMNS = [
  { key: "n", label: "#", numeric: true, value: (v) => v.n },
  { key: "title", label: "Title", fixed: true, value: (v) => v.title.toLowerCase() },
  { key: "channel", label: "Channel", needs: "channels", value: (v) => v.channel ?? "" },
  { key: "topic", label: "Topic", needs: "topic", value: (v) => v.topic ?? "" },
  { key: "duration", label: "Length", numeric: true, value: (v) => v.duration, display: (v) => formatClock(v.duration) },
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

export function renderTable() {
  const columns = visibleColumns();
  const rows = sortVideos(state.filtered);
  const shown = rows.slice(0, state.page * PAGE_SIZE);

  $("#tableHint").textContent = `${integer.format(rows.length)} videos`;
  $("#videoTable thead").innerHTML = `<tr>${columns.map((c) => {
    const sorted = state.sort.key === c.key ? ` sorted${state.sort.direction > 0 ? " asc" : ""}` : "";
    return `<th data-k="${c.key}" class="${c.numeric ? "num" : ""}${sorted}">${c.label}</th>`;
  }).join("")}</tr>`;

  $("#videoTable tbody").innerHTML = shown.map((video) => {
    const cells = columns.map((c) => {
      if (c.key === "title") {
        const tags = state.caps.tags && video.tags.length ? `<div class="tag">${escapeHtml(video.tags.slice(0, 4).join(" · "))}</div>` : "";
        return `<td class="title"><a href="${escapeHtml(video.url)}" target="_blank" rel="noopener">${escapeHtml(video.title)}</a>${tags}</td>`;
      }
      return `<td class="${c.numeric ? "num" : ""}">${escapeHtml((c.display ?? c.value)(video))}</td>`;
    }).join("");
    const open = state.expanded.has(video.n);
    const detail = open
      ? `<tr class="detail"><td colspan="${columns.length}"><div class="detail-grid"><div>${chaptersHtml(video)}</div><div>${transcriptHtml(video)}</div></div></td></tr>`
      : "";
    return `<tr class="row${open ? " open" : ""}" data-n="${video.n}">${cells}</tr>${detail}`;
  }).join("") || `<tr><td colspan="${columns.length}" class="muted empty">No videos match the filters.</td></tr>`;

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
  $("#videoTable thead").addEventListener("click", (event) => {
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
    if (event.target.closest("a, select, .detail")) return;
    const row = event.target.closest("tr.row");
    if (!row) return;
    const n = Number(row.dataset.n);
    if (state.expanded.has(n)) state.expanded.delete(n);
    else state.expanded.add(n);
    notify("table");
  });

  $("#videoTable tbody").addEventListener("change", (event) => {
    if (event.target.dataset.act !== "lang") return;
    state.transcriptLang.set(Number(event.target.dataset.n), event.target.value);
    notify("table");
  });

  $("#moreBtn").addEventListener("click", () => { state.page += 1; notify("table"); });
}
