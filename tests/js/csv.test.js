import assert from "node:assert/strict";
import { test } from "node:test";

import { datasetFromCsv, datasetToCsv, parseCsv } from "../../public/js/core/csv.js";
import { normalizeDataset } from "../../public/js/core/model.js";
import { TODAY } from "./helpers.js";

test("parseCsv handles quotes, escaped quotes, CRLF and semicolons", () => {
  assert.deepEqual(parseCsv('a;b\r\n"x;1";"say ""hi"""\r\n\r\n'), [["a", "b"], ["x;1", 'say "hi"']]);
  assert.deepEqual(parseCsv("﻿a,b\n1,2"), [["a", "b"], ["1", "2"]]);
});

test("imports the legacy Slovak export", () => {
  const legacy = [
    "#;Názov;Téma;Dĺžka;Minúty;Nahraté;Zhliadnutia;Lajky;Kapitol;Max. rozlíšenie;Prepis;URL",
    "1;A Gentle Introduction;Základy ML;0:12:45;12,75;26.11.2018;1811674;27835;7;720;ručný;https://www.youtube.com/watch?v=Gv9_4yMHFhI",
  ].join("\n");
  const { source, videos } = datasetFromCsv(legacy, "Machine Learning.csv");
  assert.equal(source, "csv");
  assert.deepEqual(
    { ...videos[0] },
    {
      n: 1, id: "Gv9_4yMHFhI", url: "https://www.youtube.com/watch?v=Gv9_4yMHFhI", title: "A Gentle Introduction",
      channel: undefined, topic: "Základy ML", duration: 765, date: "2018-11-26", views: 1811674, likes: 27835,
      comments: undefined, tags: [], chapters: [], chapterCount: 7, hd: true, captions: true, transcript: "ručný", watched: undefined,
    },
  );
});

test("falls back to Minutes when Duration is missing", () => {
  const { videos } = datasetFromCsv("Title,Minutes\nShort,1.5", "x.csv");
  assert.equal(videos[0].duration, 90);
});

test("rejects files without the required columns", () => {
  assert.throws(() => datasetFromCsv("Name,Views\nA,1", "x.csv"), /Title and Duration/);
});

test("export can be imported again without losing data", () => {
  const raw = datasetFromCsv("Title,Duration,Uploaded,Views,Tags,URL\n\"Hello, world\",0:10:00,2024-01-02,42,\"a, b\",https://youtu.be/Gv9_4yMHFhI", "x.csv");
  const { videos } = normalizeDataset(raw, TODAY);
  const plan = new Map([[1, { day: 3, date: new Date(2026, 11, 1) }]]);
  const csv = datasetToCsv(videos, plan);

  assert.ok(csv.startsWith("﻿#,Title,"));
  assert.ok(csv.includes(",3,2026-12-01,"));
  const again = datasetFromCsv(csv, "x.csv").videos[0];
  assert.equal(again.title, "Hello, world");
  assert.equal(again.duration, 600);
  assert.equal(again.date, "2024-01-02");
  assert.deepEqual(again.tags, ["a", "b"]);
  assert.equal(again.id, "Gv9_4yMHFhI");
});

test("exports viewing progress and imports the watched flag again", () => {
  const raw = datasetFromCsv("Title,Duration\nA,0:10:00\nB,0:10:00\nC,0:10:00", "x.csv");
  const { videos } = normalizeDataset(raw, TODAY);
  const csv = datasetToCsv(videos, new Map(), new Map([[1, 600], [2, 150]]));

  const header = parseCsv(csv)[0];
  const rows = parseCsv(csv).slice(1).map((r) => [r[header.indexOf("Watched")], r[header.indexOf("Watched minutes")]]);
  assert.deepEqual(rows, [["yes", "10.00"], ["no", "2.50"], ["no", "0.00"]]);
  assert.deepEqual(datasetFromCsv(csv, "x.csv").videos.map((v) => v.watched), [true, false, false]);
});
