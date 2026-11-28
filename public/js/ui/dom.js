/** Thin DOM helpers shared by all views. */

/** @param {string} selector @param {ParentNode} [root] @returns {any} first match or null */
export const $ = (selector, root = document) => root.querySelector(selector);

/** @param {string} selector @param {ParentNode} [root] @returns {any[]} all matches */
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Escape text for HTML content and attribute values. @param {unknown} value @returns {string} */
export const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ENTITIES[c]);

/**
 * Let the browser save `content` as a file. Nothing is uploaded or persisted.
 * @param {string} fileName
 * @param {string} content
 * @param {string} mimeType
 */
export function downloadText(fileName, content, mimeType) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([content], { type: mimeType }));
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** @param {string} name @returns {string} name without characters forbidden in file names */
export const safeFileName = (name) => name.replace(/[\\/:*?"<>|]/g, "").trim().slice(0, 80) || "playlist";
