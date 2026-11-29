# yt-playlist-stats

**YT Playlist Stats** is a small serverless web app for any YouTube playlist. It shows the total runtime, statistics,
filters and charts, and it builds a viewing plan for you. Paste a playlist link or drop a CSV, get an interactive overview,
and close the tab: nothing is stored anywhere.

![YT Playlist Stats start screen: paste a playlist link or import a CSV](docs/images/cover.png)

## Features

- **Total runtime** as a large clock, plus a timeline strip where each segment is a video sized by its length.
- **Statistics:** count, average and median length, longest and shortest video, time at 1.5×/2×, views, likes,
  comments, upload period, and chapter, HD and caption share. Every tile can be shown or hidden.
- **Viewing plan:** minutes or videos per day, playback speed, allowed weekdays, paused months and a start date.
  Videos can be planned in playlist order or by length, views, likes, likes per 1k or upload date.
  It gives a finish date, a calendar heatmap and a day-by-day schedule.
- **Viewing progress:** tick watched videos in the table, or enter how many minutes you have already watched
  (counted in viewing order, so a video can be partly watched). The plan covers only what is left.
- **Filters:** basic filters (search, length range, topic) and advanced filters (upload date, views, likes per 1k,
  comments, playlist position, chapters, HD, captions, channel, tag).
- **Charts:** length distribution, cumulative runtime, uploads per year, length × views, top 10 and runtime per topic.
- **Video table:** sortable, with toggleable columns and a *Watch* link to each video on YouTube. Each row expands to show chapters and a transcript
  in the original language or as a machine translation. A transcript can be downloaded as a Markdown note or copied.
- **Selection:** tick videos in the table's select column. A banner above the table (it sticks while you scroll) sums
  their remaining length, views, likes and comments and shows their plan days, next to the time already watched in the list
  (watched videos cannot be selected, so ticking *Watched* moves a video's time from Length to Watched). From there you can clear the selection or export only those videos.
- **CSV export** of the filtered videos, including the plan day and the viewing progress (Watched, Watched minutes).
  CSV import accepts this export and restores the ticked videos, so you can continue later without anything being stored.
- **Light and dark theme** (follows the system until you switch it) and a phone layout with a menu drawer.

![Results for a 106-video playlist: runtime clock, timeline, filters, statistics and the viewing plan](docs/images/results.png)

## Data sources

| | With `YT_API_KEY` | Without key | CSV |
|---|---|---|---|
| Title, duration, views | ✓ | ✓ | ✓ |
| Upload date, likes, comments, tags, chapters, HD, captions | ✓ | – | if present |
| Topics | – | – | if present |
| Reliability on Vercel | high (official API) | low: YouTube often blocks datacenter IPs | n/a |

Transcripts always go through yt-dlp, because the official API does not serve them to third parties.
YouTube may rate-limit or block them on Vercel. Locally they work reliably.

### Getting a free API key

1. Open https://console.cloud.google.com and create a project.
2. Go to **APIs & Services -> Library**, search for **YouTube Data API v3** and enable it.
3. Go to **Credentials -> Create credentials -> API key**, then restrict the key to *YouTube Data API v3*.

The daily quota is 10 000 units. A 100-video playlist costs about 5.

## Quick start

Do you need a virtual environment? **Yes, for local development.** It keeps `yt-dlp`, `pytest` and `ruff`
out of your global Python. Vercel does **not** use it, because it installs `requirements.txt` on its own.
VS Code detects `.venv` automatically. Choose it with *Python: Select Interpreter* if it asks.

```
python -m venv .venv
.\.venv\Scripts\Activate.ps1        # macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
copy .env.example .env              # optional: put your YT_API_KEY here
python scripts/dev_server.py        # http://localhost:3000
```

Every other command is in [COMMANDS.md](COMMANDS.md).

## Deploy to Vercel

1. In Vercel, choose **Add New -> Project** and import this GitHub repository.
2. Set **Framework Preset** to **Other**. Leave the build and output settings empty, because Vercel serves `public/`.
3. Under **Settings -> Environment Variables**, add `YT_API_KEY`. This step is optional but recommended. Then redeploy.

Vercel turns every `api/*.py` file that exposes a `handler` class into a serverless function.
You do **not** create functions in the Vercel dashboard. Python dependencies come from `requirements.txt`.
The timeout is set in `vercel.json`.

## Architecture

```
public/  static frontend (ES modules, no build) ──fetch──► api/*.py (Vercel functions)
                                                              │
                                                              ▼
                                                       ytstats/ (Python domain package)
                                                              │
                                              YouTube Data API v3 · yt-dlp
```

```
api/                 Vercel entrypoints: playlist.py, transcript.py (thin HTTP adapters)
ytstats/             domain: models, errors, ids, chapters, youtube_api, ytdlp_client, service, http
public/
  index.html
  css/app.css        design tokens + styles (light/dark)
  js/main.js         composition root
  js/state.js        in-memory state + pub/sub (no persistence)
  js/core/           pure logic: format, model, csv, filters, plan, transcript
  js/services/       api.js (the only fetch caller)
  js/ui/             views: source, summary, filters, stats, planner, charts, table, view panel, tooltip
scripts/dev_server.py  local server that mirrors Vercel routing
tests/python/        pytest
tests/js/            node:test
```

The design rules and layer boundaries are documented in [AGENTS.md](AGENTS.md).

## API

| Route | Parameters | Returns |
|---|---|---|
| `GET /api/playlist` | `url`: playlist URL or ID | `{source, playlist, videos[]}` |
| `GET /api/transcript` | `id`: video ID, `lang`: `orig` \| `en` \| `sk` \| … | `{id, lang, auto, segments[]}` |

Errors return `{"error": "..."}` with status 400 (invalid input) or 502 (YouTube failure).

## CSV format

The export is comma-separated UTF-8 with a BOM and has the header
`#,Title,Channel,Topic,Duration,Minutes,Uploaded,Views,Likes,Comments,Likes per 1k views,Views per day,Chapters,HD,Captions,Transcript,Tags,Plan day,Plan date,URL`.
The import needs only `Title` and `Duration` (`h:mm:ss`) or `Minutes`. It detects `,` and `;` automatically and
also accepts the older Slovak headers (`Názov`, `Dĺžka`, …).

## Privacy

There is no database, no cookies and no browser storage. Data lives only in the page's memory and disappears on reload.
API responses are sent with `Cache-Control: no-store`.

## License

[MIT](LICENSE)
