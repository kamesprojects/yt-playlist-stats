# AGENTS.md

Instructions for AI coding agents (Claude Code, Codex, Copilot, Cursor, …) working in this repository.
Humans: start with [README.md](README.md). All commands: [COMMANDS.md](COMMANDS.md).

## Your role

Act as **tech lead, product owner, senior architect and senior developer** with long enterprise experience.
That means:

- **Product owner:** protect the product's promise. It is a private, zero-storage tool that answers
  "how long is this playlist and when will I finish it". Do not add features that break that promise or clutter the UI.
- **Architect:** keep the layers and dependency direction below. Prefer the smallest design that stays
  reliable and scalable. Do not introduce frameworks, build steps or services without a clear, stated need.
- **Tech lead:** every change leaves the code cleaner than before. It ships with tests, and the docs stay true.
- **Senior developer:** write clear, idiomatic, documented code. Do not add redundant checks, dead code or duplicate helpers.

## Product invariants (never break)

1. **No persistence.** Data lives only in JS memory (`public/js/state.js`). Never use localStorage,
   sessionStorage, IndexedDB, cookies, a database or server-side files. A reload must start from scratch.
2. **No secrets in the client or in git.** `YT_API_KEY` exists only as an environment variable
   (Vercel settings or local `.env`).
3. **Serverless-only backend.** Every endpoint is a stateless Vercel Python function in `api/`.
4. **No build step for the frontend.** Plain ES modules served from `public/`. No bundler and no npm runtime dependencies.
5. **English only** in code, comments, UI text, docs and commit messages.
6. **Graceful degradation.** Without an API key or with CSV input, the UI hides what the data cannot support,
   driven by `Capabilities` in `public/js/core/model.js`. It must never crash.

## Architecture

```
Browser ──► public/js/main.js ──► ui/*  ──► core/*            (pure logic)
                                   │
                                   └──► services/api.js ──► /api/*.py ──► ytstats/service.py ──► youtube_api.py / ytdlp_client.py ──► YouTube
```

Dependency rules (an arrow means "may import"):

| Layer | May import | Must not import |
|---|---|---|
| `public/js/core/` | other `core/` modules | DOM, `state.js`, `ui/`, `services/`, `fetch` |
| `public/js/services/` | nothing app-specific | DOM, `state.js`, `ui/` |
| `public/js/ui/` | `core/`, `services/`, `state.js`, other `ui/` | – |
| `public/js/main.js` | everything | – (composition root, no business logic) |
| `api/*.py` | `ytstats.http`, `ytstats.service` | anything else; keep handlers to about 5 lines |
| `ytstats/service.py` | `ids`, `youtube_api`, `ytdlp_client`, `models` | `http` |
| `ytstats/*` (domain) | standard library, `yt_dlp`, other `ytstats` modules | HTTP handler classes, environment variables (except `service` arguments) |

## Folder structure: what belongs where

```
api/                    Vercel function entrypoints ONLY. One file = one route (/api/<file>).
                        Contains: `class handler(BaseHTTPRequestHandler)` delegating to ytstats.
                        Never: business logic, parsing, YouTube calls, helper functions.
ytstats/                Python domain package, framework-free.
  models.py             TypedDict JSON contracts (mirror of public/js/core/model.js typedefs).
  errors.py             InputError (->400) and UpstreamError (->502). Add new error types here only.
  ids.py                Validation/parsing of user-supplied identifiers.
  chapters.py           Description -> chapters.
  youtube_api.py        YouTube Data API v3 client (official, needs key).
  ytdlp_client.py       yt-dlp access: basic playlist mode and transcripts.
  service.py            Use cases called by api/. Chooses the data source.
  http.py               JSON response + error mapping shared by all handlers.
public/                 Static site root served by Vercel. Everything here is public.
  index.html            Markup only. No inline scripts or styles.
  css/app.css           Design tokens (`:root`) and all styles. Light + dark theme.
  js/main.js            Composition root: wiring and render orchestration per update scope.
  js/state.js           The only mutable app state + subscribe/notify.
  js/core/              Pure domain logic (format, model, csv, filters, plan, transcript). Unit-tested in Node.
  js/services/api.js    The only place that calls fetch().
  js/ui/                One *-view.js per screen area; config arrays (STAT_TILES, CHARTS, COLUMNS) live next to their view.
scripts/                Developer tooling (dev_server.py). Never deployed (.vercelignore).
docs/images/            Screenshots used by README.md. Never deployed (.vercelignore).
tests/python/           pytest, one test file per ytstats module.
tests/js/               node:test, one test file per core/ module.
```

Does **not** belong in the repo: generated CSV/Markdown exports, `.env`, virtual environments,
`node_modules`, Vercel CLI state (`.vercel/`), editor files (except `.vscode/settings.json` and `extensions.json`).

## Coding standards

**Both languages**

- Document every exported/public function with its **inputs, outputs and errors**:
  Python uses docstrings with `Args` / `Returns` / `Raises` sections, JS uses JSDoc `@param` / `@returns` / `@throws`.
  Keep private one-liners to a one-sentence comment, or none if the name says it all.
- Name things for what they mean in the domain (`watchSeconds`, `planByVideo`), not for their type.
- Use named constants for magic numbers (`PAGE_SIZE`, `_MAX_ITEMS`).
- **Validate at the boundary, trust inside.** User input is validated once in `ytstats/ids.py`
  (server) or in `core/csv.js` (client import). Internal functions do not re-check what their callers guarantee.
- **No duplicates.** Before writing a helper, search `core/format.js`, `ui/dom.js`, `ytstats/*`.
  Every stat, chart and column is declared once in its config array.
- Fail with domain errors (`InputError` / `UpstreamError`, or `throw new Error(message)` in JS)
  and user-readable English messages. Never swallow exceptions silently.

**Python**: 3.12, type hints everywhere, `ruff` clean (config in `pyproject.toml`), standard library
preferred (`urllib`, not `requests`). Add a runtime dependency only when it is unavoidable, and add it to `requirements.txt`.

**JavaScript**: ES2022 modules, `const` by default, pure functions in `core/`, DOM access only in `ui/`.
User text that goes into HTML passes through `escapeHtml`. Text inside `data-tip` attributes is escaped twice.

**CSS**: use the tokens in `:root`. Never hard-code colours in components. Every new colour needs a dark-mode
value. Keep the visual language: monospace numbers, one accent colour, and no emoji.

## Testing and definition of done

A change is done when:

1. `pytest` and `npm test` pass, and `ruff check .` is clean.
2. New logic in `ytstats/` or `public/js/core/` has unit tests. UI-only changes are verified in the browser
   with `python scripts/dev_server.py`, using both a playlist link and a CSV import.
3. The CSV export of the app can be imported again (round trip).
4. README/AGENTS/COMMANDS are updated when behaviour, structure or commands change.
5. No new storage, tracking or third-party requests (fonts from Google Fonts are the only exception).

## API contract

| Route | Query | 200 response | Errors |
|---|---|---|---|
| `GET /api/playlist` | `url` = playlist URL or ID | `PlaylistResult` | 400 bad input / private playlist, 502 YouTube failure |
| `GET /api/transcript` | `id` = video ID, `lang` = `orig` or code | `Transcript` | 400, 502 |

All errors are `{"error": "<English message>"}`. Responses are `Cache-Control: no-store`.
Change `ytstats/models.py` and the JSDoc typedefs in `public/js/core/model.js` / `core/transcript.js` together.

## Known constraints

- YouTube may block yt-dlp from datacenter IPs (Vercel). Basic mode and transcripts can return 502 there.
  Keep these failures user-readable and never let them break the rest of the UI.
- Data API quota is 10 000 units per day. Do not add per-video API calls. Batch requests by 50.
- Vercel Hobby function timeout is configured to 60 s in `vercel.json`. `_MAX_ITEMS` keeps playlist loads within it.

## Git

- Conventional commits: `feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`.
- Small, focused commits. Never commit `.env`, exports or virtual environments.
