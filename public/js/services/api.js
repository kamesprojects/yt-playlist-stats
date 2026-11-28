/**
 * HTTP client for the serverless functions in /api. The only module that calls fetch().
 */

/**
 * @param {string} url
 * @returns {Promise<any>} decoded JSON body
 * @throws {Error} with the server's `error` message on non-2xx responses
 */
async function getJson(url) {
  const response = await fetch(url);
  const body = await response.json().catch(() => ({ error: `Server responded with ${response.status}.` }));
  if (!response.ok) throw new Error(body.error ?? `Server responded with ${response.status}.`);
  return body;
}

/**
 * @param {string} playlistUrl playlist URL or ID as typed by the user
 * @returns {Promise<import("../core/model.js").RawDataset>}
 */
export const fetchPlaylist = (playlistUrl) => getJson(`/api/playlist?url=${encodeURIComponent(playlistUrl)}`);

/**
 * @param {string} videoId
 * @param {string} lang "orig" or a language code
 * @returns {Promise<import("../core/transcript.js").Transcript>}
 */
export const fetchTranscript = (videoId, lang) =>
  getJson(`/api/transcript?id=${encodeURIComponent(videoId)}&lang=${encodeURIComponent(lang)}`);
