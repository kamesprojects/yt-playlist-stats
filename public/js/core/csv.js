/**
 * CSV import/export of playlist data.
 *
 * Export: RFC 4180, comma separated, UTF-8 with BOM (so Excel detects the encoding).
 * Import: comma or semicolon (auto-detected); English headers and the legacy Slovak
 * headers of the original `videa.csv` are both accepted.
 * Pure functions: no DOM, no state.
 */

import { formatClock, toIsoDate } from "./format.js";

/**
 * One CSV column. `header` is written on export; `aliases` are extra names accepted on import.
 * `parse` (import) returns the field value from a cell; `format` (export) returns the cell text.
 * @typedef {{key: string, header: string, aliases?: string[], parse?: (cell: string) => any,
 *            format?: (video: import("./model.js").Video, plan?: PlanEntry, watchedSeconds?: number) => any}} Column
 * @typedef {{day: number, date: Date}} PlanEntry
 */

/** @param {string} cell @returns {number|null} accepts "1 234,5", "1234.5" */
export function parseNumber(cell) {
  if (!cell.trim()) return null;
  const n = Number(cell.replace(/[\s ]/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/** @param {string} cell @returns {number|null} seconds from "h:mm:ss" or "mm:ss" */
export function parseClock(cell) {
  if (!cell.includes(":")) return null;
  const parts = cell.trim().split(":").map(Number);
  return parts.some(Number.isNaN) ? null : parts.reduce((acc, p) => acc * 60 + p, 0);
}

/** @param {string} cell @returns {string|null} "YYYY-MM-DD" from ISO or "dd.mm.yyyy" */
export function parseDate(cell) {
  const dotted = cell.trim().match(/^(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4})$/);
  if (dotted) return `${dotted[3]}-${dotted[2].padStart(2, "0")}-${dotted[1].padStart(2, "0")}`;
  return cell.trim().match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? null;
}

/** @param {string} cell @returns {boolean|null} */
export function parseBool(cell) {
  const v = cell.trim().toLowerCase();
  if (["yes", "true", "1", "áno", "ano"].includes(v)) return true;
  if (["no", "false", "0", "nie"].includes(v)) return false;
  return null;
}

/** @param {string} url @returns {string|null} 11-character video ID from watch/short/youtu.be URLs */
export const videoIdFromUrl = (url) => url.match(/(?:[?&]v=|youtu\.be\/|shorts\/)([\w-]{11})/)?.[1] ?? null;

const text = (cell) => cell.trim() || null;
const yesNo = (value) => (value == null ? "" : value ? "yes" : "no");

/** @type {Column[]} */
const COLUMNS = [
  { key: "n", header: "#", aliases: ["poradie"], parse: parseNumber, format: (v) => v.n },
  { key: "title", header: "Title", aliases: ["názov"], parse: text, format: (v) => v.title },
  { key: "channel", header: "Channel", aliases: ["kanál"], parse: text, format: (v) => v.channel },
  { key: "topic", header: "Topic", aliases: ["téma"], parse: text, format: (v) => v.topic },
  { key: "duration", header: "Duration", aliases: ["dĺžka"], parse: parseClock, format: (v) => formatClock(v.duration) },
  { key: "minutes", header: "Minutes", aliases: ["minúty"], parse: parseNumber, format: (v) => (v.duration / 60).toFixed(2) },
  { key: "date", header: "Uploaded", aliases: ["nahraté", "upload_date"], parse: parseDate, format: (v) => v.date },
  { key: "views", header: "Views", aliases: ["zhliadnutia"], parse: parseNumber, format: (v) => v.views },
  { key: "likes", header: "Likes", aliases: ["lajky"], parse: parseNumber, format: (v) => v.likes },
  { key: "comments", header: "Comments", aliases: ["komentáre"], parse: parseNumber, format: (v) => v.comments },
  { key: "likesPer1k", header: "Likes per 1k views", format: (v) => v.likesPer1k?.toFixed(1) },
  { key: "viewsPerDay", header: "Views per day", format: (v) => v.viewsPerDay?.toFixed(1) },
  { key: "chapterCount", header: "Chapters", aliases: ["kapitol"], parse: parseNumber, format: (v) => v.chapterCount },
  { key: "maxHeight", header: "Max resolution", aliases: ["max. rozlíšenie"], parse: parseNumber },
  { key: "hd", header: "HD", parse: parseBool, format: (v) => yesNo(v.hd) },
  { key: "captions", header: "Captions", aliases: ["titulky"], parse: parseBool, format: (v) => yesNo(v.captions) },
  { key: "transcript", header: "Transcript", aliases: ["prepis"], parse: text, format: (v) => v.transcript },
  { key: "tags", header: "Tags", aliases: ["tagy"], parse: (c) => c.split(",").map((t) => t.trim()).filter(Boolean), format: (v) => v.tags.join(", ") },
  { key: "planDay", header: "Plan day", format: (_, plan) => plan?.day },
  { key: "planDate", header: "Plan date", format: (_, plan) => plan && toIsoDate(plan.date) },
  { key: "watched", header: "Watched", aliases: ["pozreté"], parse: parseBool, format: (v, _, seen = 0) => yesNo(seen >= v.duration) },
  { key: "watchedMinutes", header: "Watched minutes", format: (_, __, seen = 0) => (seen / 60).toFixed(2) },
  { key: "url", header: "URL", parse: text, format: (v) => v.url },
];

/**
 * Tokenize CSV text (quoted cells, escaped quotes, CRLF). Delimiter is detected from the header line.
 * @param {string} input
 * @returns {string[][]} non-empty rows
 */
export function parseCsv(input) {
  const source = input.replace(/^﻿/, "");
  const header = source.split("\n", 1)[0];
  const delimiter = (header.match(/;/g) ?? []).length > (header.match(/,/g) ?? []).length ? ";" : ",";
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (source[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  row.push(cell);
  rows.push(row);
  return rows.filter((r) => r.some((x) => x.trim()));
}

/**
 * @param {string} input CSV file content
 * @param {string} fileName used as the playlist title
 * @returns {import("./model.js").RawDataset}
 * @throws {Error} when required columns are missing or no video rows remain
 */
export function datasetFromCsv(input, fileName) {
  const [head, ...body] = parseCsv(input);
  const names = (head ?? []).map((h) => h.trim().toLowerCase());
  const present = COLUMNS
    .filter((c) => c.parse)
    .map((column) => ({ column, at: names.findIndex((n) => n === column.header.toLowerCase() || column.aliases?.includes(n)) }))
    .filter(({ at }) => at >= 0);
  const keys = new Set(present.map(({ column }) => column.key));
  if (!keys.has("title") || (!keys.has("duration") && !keys.has("minutes"))) {
    throw new Error("The CSV needs at least the columns Title and Duration (or Minutes).");
  }

  const videos = body.map((cells, row) => {
    const field = Object.fromEntries(present.map(({ column, at }) => [column.key, column.parse(cells[at] ?? "")]));
    const url = field.url ?? "";
    return {
      n: field.n ?? row + 1,
      id: videoIdFromUrl(url),
      url,
      title: field.title,
      channel: field.channel,
      topic: field.topic,
      duration: field.duration ?? Math.round((field.minutes ?? 0) * 60),
      date: field.date,
      views: field.views,
      likes: field.likes,
      comments: field.comments,
      tags: field.tags ?? [],
      chapters: [],
      chapterCount: field.chapterCount,
      hd: field.maxHeight != null ? field.maxHeight >= 720 : field.hd,
      captions: field.captions ?? (field.transcript ? !["none", "nie", "no"].includes(field.transcript.toLowerCase()) : null),
      transcript: field.transcript,
      watched: field.watched,
    };
  }).filter((v) => v.title && v.duration > 0);

  if (!videos.length) throw new Error("No videos found in the file.");
  return { source: "csv", playlist: { title: fileName.replace(/\.csv$/i, ""), channel: null, total: videos.length }, videos };
}

/**
 * @param {import("./model.js").Video[]} videos rows in output order
 * @param {Map<number, PlanEntry>} plan viewing plan keyed by playlist position
 * @param {Map<number, number>} [watchedSeconds] viewing progress keyed by playlist position
 * @returns {string} CSV text with BOM
 */
export function datasetToCsv(videos, plan, watchedSeconds = new Map()) {
  const columns = COLUMNS.filter((c) => c.format);
  const quote = (value) => {
    const s = value == null ? "" : String(value);
    return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const lines = videos.map((v) => columns.map((c) => quote(c.format(v, plan.get(v.n), watchedSeconds.get(v.n)))).join(","));
  return `﻿${[columns.map((c) => c.header).join(","), ...lines].join("\r\n")}`;
}
