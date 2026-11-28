import { normalizeVideo } from "../../public/js/core/model.js";

export const TODAY = new Date(2026, 10, 28);

/** Build a normalized video with sensible defaults; override any raw field. */
export const video = (overrides = {}) => normalizeVideo({
  n: 1, id: "Gv9_4yMHFhI", title: "Video", duration: 600, date: "2025-11-28",
  views: 1000, likes: 50, comments: 5, tags: [], chapters: [], channel: "StatQuest",
  ...overrides,
}, "api", TODAY);
