/**
 * Number, time and date formatting plus tiny math helpers.
 * Pure functions: no DOM, no state. Safe to import from Node tests.
 */

const LOCALE = "en-GB";

export const integer = new Intl.NumberFormat(LOCALE);
export const decimal = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });
export const compact = new Intl.NumberFormat(LOCALE, { notation: "compact", maximumFractionDigits: 1 });

/** @param {number[]} values @returns {number} */
export const sum = (values) => values.reduce((a, b) => a + b, 0);

/** @param {number[]} values @returns {number} median, 0 for an empty list */
export function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** @param {number} seconds @returns {string} "h:mm:ss", e.g. 107435 -> "29:50:35" */
export function formatClock(seconds) {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}:${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** @param {number} seconds @returns {string} video offset "mm:ss" or "h:mm:ss", e.g. 95 -> "01:35" */
export function formatOffset(seconds) {
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** @param {number} seconds @returns {string} "29 h 51 min" or "45 min" */
export function formatHuman(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
}

/** @param {number} minutes @returns {string} "45 min" or "1 h 06" */
export function formatMinutes(minutes) {
  if (minutes < 60) return `${Math.round(minutes)} min`;
  return `${Math.floor(minutes / 60)} h ${String(Math.round(minutes % 60)).padStart(2, "0")}`;
}

/** @param {Date|null} date @returns {string} "26 Nov 2018", "" for null */
export const formatDate = (date) =>
  date ? date.toLocaleDateString(LOCALE, { day: "numeric", month: "short", year: "numeric" }) : "";

/** @param {Date} date @returns {string} "Sun, 3 January 2027" */
export const formatDateLong = (date) =>
  date.toLocaleDateString(LOCALE, { weekday: "short", day: "numeric", month: "long", year: "numeric" });

/** @param {Date} date @returns {string} local calendar date as "YYYY-MM-DD" */
export const toIsoDate = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** @param {string} iso "YYYY-MM-DD" @returns {Date} local midnight of that day */
export function fromIsoDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** @returns {Date} today at local midnight */
export function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/** @param {number} speed @returns {string} "1.25×" */
export const formatSpeed = (speed) => `${speed}×`;
