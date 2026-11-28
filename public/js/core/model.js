/**
 * Domain model: turns raw API/CSV data into normalized videos with derived fields.
 * Pure functions: no DOM, no state.
 *
 * @typedef {{t: number, title: string}} Chapter
 *
 * @typedef {Object} RawVideo            Shape produced by /api/playlist (ytstats/models.py) or csv.js
 * @property {number} n                  1-based playlist position
 * @property {string|null} id            YouTube video ID
 * @property {string} title
 * @property {number} duration           seconds
 * @property {string|null} [date]        "YYYY-MM-DD"
 * @property {string|null} [channel]
 * @property {number|null} [views]
 * @property {number|null} [likes]
 * @property {number|null} [comments]
 * @property {string[]} [tags]
 * @property {Chapter[]} [chapters]
 * @property {number|null} [chapterCount] only from CSV, where chapter details are not available
 * @property {boolean|null} [hd]
 * @property {boolean|null} [captions]
 * @property {string|null} [topic]       only from CSV
 * @property {string|null} [transcript]  only from CSV ("manual", "automatic", "none", …)
 * @property {string} [url]
 *
 * @typedef {RawVideo & {
 *   url: string, tags: string[], chapters: Chapter[], chapterCount: number|null,
 *   uploaded: Date|null, ageDays: number|null, likesPer1k: number|null,
 *   viewsPerDay: number|null, searchText: string
 * }} Video
 *
 * @typedef {{source: "api"|"basic"|"csv", playlist: {id?: string, title: string|null, channel: string|null, total: number}, videos: RawVideo[]}} RawDataset
 * @typedef {{source: RawDataset["source"], playlist: RawDataset["playlist"], videos: Video[]}} Dataset
 *
 * @typedef {Object} Capabilities  Which optional fields exist in the dataset; drives which UI is shown.
 * @property {boolean} date
 * @property {boolean} views
 * @property {boolean} likes
 * @property {boolean} comments
 * @property {boolean} tags
 * @property {boolean} chapters
 * @property {boolean} hd
 * @property {boolean} captions
 * @property {boolean} topic
 * @property {boolean} channels  more than one channel
 */

import { startOfToday } from "./format.js";

const DAY_MS = 86_400_000;

/**
 * @param {RawVideo} raw
 * @param {RawDataset["source"]} source
 * @param {Date} today reference date for age-based metrics
 * @returns {Video}
 */
export function normalizeVideo(raw, source, today) {
  const tags = raw.tags ?? [];
  const chapters = raw.chapters ?? [];
  const uploaded = raw.date ? new Date(`${raw.date}T00:00:00`) : null;
  const ageDays = uploaded ? Math.max(1, Math.round((today - uploaded) / DAY_MS)) : null;
  return {
    ...raw,
    url: raw.url || (raw.id ? `https://www.youtube.com/watch?v=${raw.id}` : ""),
    tags,
    chapters,
    chapterCount: raw.chapterCount ?? (source === "basic" ? null : chapters.length),
    uploaded,
    ageDays,
    likesPer1k: raw.views && raw.likes != null ? (raw.likes / raw.views) * 1000 : null,
    viewsPerDay: raw.views != null && ageDays ? raw.views / ageDays : null,
    searchText: `${raw.title} ${tags.join(" ")}`.toLowerCase(),
  };
}

/**
 * @param {RawDataset} raw
 * @param {Date} [today]
 * @returns {Dataset}
 */
export function normalizeDataset(raw, today = startOfToday()) {
  return { ...raw, videos: raw.videos.map((v) => normalizeVideo(v, raw.source, today)) };
}

/**
 * @param {Video[]} videos
 * @returns {Capabilities}
 */
export function detectCapabilities(videos) {
  const any = (pick) => videos.some((v) => pick(v) != null && pick(v) !== "");
  return {
    date: any((v) => v.uploaded),
    views: any((v) => v.views),
    likes: any((v) => v.likes),
    comments: any((v) => v.comments),
    tags: videos.some((v) => v.tags.length),
    chapters: any((v) => v.chapterCount),
    hd: any((v) => v.hd),
    captions: any((v) => v.captions),
    topic: any((v) => v.topic),
    channels: new Set(videos.map((v) => v.channel).filter(Boolean)).size > 1,
  };
}
