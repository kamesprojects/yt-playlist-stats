/** Landing screen: playlist URL form and CSV drop zone. Emits a RawDataset through `onLoaded`. */

import { datasetFromCsv } from "../core/csv.js";
import { fetchPlaylist } from "../services/api.js";
import { $, $$ } from "./dom.js";

const PLAYLIST_HINT = /[?&]list=|^[A-Za-z0-9_-]{12,}$/;

function showError(message) {
  $("#srcErr").textContent = message;
  $("#srcErr").hidden = !message;
}

function setBusy(busy) {
  $("#loading").hidden = !busy;
  $("#loadBtn").disabled = busy;
}

/** @param {(raw: import("../core/model.js").RawDataset) => void} onLoaded */
export function initSourceView(onLoaded) {
  $$(".seg[role=tablist] button").forEach((tab) => tab.addEventListener("click", () => {
    $$(".seg[role=tablist] button").forEach((t) => t.classList.toggle("on", t === tab));
    $("#urlForm").hidden = tab.dataset.src !== "url";
    $("#csvPane").hidden = tab.dataset.src !== "csv";
    showError("");
  }));

  $("#urlForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const url = $("#urlInput").value.trim();
    if (!PLAYLIST_HINT.test(url)) return showError("The link must contain a playlist ID (…?list=…).");
    showError("");
    setBusy(true);
    try {
      onLoaded(await fetchPlaylist(url));
    } catch (error) {
      showError(error.message);
    } finally {
      setBusy(false);
    }
  });

  const readFile = async (file) => {
    showError("");
    try {
      onLoaded(datasetFromCsv(await file.text(), file.name));
    } catch (error) {
      showError(error.message);
    }
    $("#csvInput").value = "";
  };

  const drop = $("#drop");
  ["dragenter", "dragover"].forEach((type) => drop.addEventListener(type, (e) => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach((type) => drop.addEventListener(type, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", (e) => e.dataTransfer.files[0] && readFile(e.dataTransfer.files[0]));
  $("#csvInput").addEventListener("change", (e) => e.target.files[0] && readFile(e.target.files[0]));
}

/** Show the landing screen again and clear the URL field. */
export function showSource() {
  $("#urlInput").value = "";
  $("#source").hidden = false;
}
