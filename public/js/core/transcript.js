/**
 * Transcript shaping: paragraphs, plain text and Markdown notes.
 * Pure functions: no DOM, no state.
 *
 * @typedef {{t: number, text: string}} Segment
 * @typedef {{id: string, lang: string|null, auto: boolean|null, segments: Segment[]}} Transcript
 * @typedef {{heading: string}|{t: number, text: string}} Block  chapter heading or paragraph
 */

import { formatClock, formatOffset } from "./format.js";

const TARGET_SECONDS = 60; // close a paragraph at the first sentence end after this
const HARD_LIMIT_SECONDS = 90; // …or unconditionally after this

/**
 * Group caption segments into ~1-minute paragraphs and insert chapter headings.
 * @param {Segment[]} segments ordered by time
 * @param {import("./model.js").Chapter[]} chapters
 * @returns {Block[]}
 */
export function toBlocks(segments, chapters) {
  const pending = [...chapters].sort((a, b) => a.t - b.t);
  const blocks = [];
  let buffer = [];
  let start = 0;
  const flush = () => {
    if (buffer.length) blocks.push({ t: start, text: buffer.join(" ") });
    buffer = [];
  };
  for (const segment of segments) {
    while (pending.length && segment.t >= pending[0].t) {
      flush();
      blocks.push({ heading: pending.shift().title });
    }
    if (!buffer.length) start = segment.t;
    buffer.push(segment.text);
    const elapsed = segment.t - start;
    if ((elapsed >= TARGET_SECONDS && /[.!?]$/.test(segment.text)) || elapsed >= HARD_LIMIT_SECONDS) flush();
  }
  flush();
  return blocks;
}

/** @param {Transcript} transcript @returns {number} */
export const countWords = (transcript) =>
  transcript.segments.reduce((acc, s) => acc + s.text.split(/\s+/).filter(Boolean).length, 0);

/** @param {Block[]} blocks @returns {string} paragraphs separated by blank lines */
export const toPlainText = (blocks) => blocks.map((b) => ("heading" in b ? `## ${b.heading}` : b.text)).join("\n\n");

/** @param {string} url @param {number} seconds @returns {string} YouTube link that starts at `seconds` */
export const linkAt = (url, seconds) => `${url}&t=${Math.floor(seconds)}s`;

/**
 * Markdown note with YAML front matter (Obsidian/Notion/Joplin friendly).
 * @param {import("./model.js").Video} video
 * @param {Transcript} transcript
 * @returns {string}
 */
export function toMarkdown(video, transcript) {
  const quoted = (s) => JSON.stringify(s);
  const front = [
    "---",
    `title: ${quoted(video.title)}`,
    `url: ${video.url}`,
    `duration: ${formatClock(video.duration)}`,
    video.date && `uploaded: ${video.date}`,
    video.views != null && `views: ${video.views}`,
    video.channel && `channel: ${quoted(video.channel)}`,
    `transcript: ${transcript.lang} (${transcript.auto ? "automatic" : "manual"})`,
    video.tags.length && `tags: [${video.tags.slice(0, 15).map(quoted).join(", ")}]`,
    "---",
  ].filter(Boolean);

  const chapters = video.chapters.length
    ? ["## Chapters", "", ...video.chapters.map((c) => `- [${formatOffset(c.t)}](${linkAt(video.url, c.t)}) ${c.title}`), ""]
    : [];

  const body = toBlocks(transcript.segments, video.chapters).flatMap((b) => ("heading" in b
    ? [`### ${b.heading}`, ""]
    : [`**[${formatOffset(b.t)}](${linkAt(video.url, b.t)})** ${b.text}`, ""]));

  return [...front, "", `# ${video.title}`, "", `[Watch on YouTube](${video.url}) · ${formatClock(video.duration)}`, "",
    ...chapters, "## Transcript", "", ...body].join("\n");
}
