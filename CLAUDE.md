# CLAUDE.md

All project rules for AI agents live in **AGENTS.md** (single source of truth, shared with other agents):

@AGENTS.md

## Claude Code specifics

- Run `python scripts/dev_server.py` to preview the app (http://localhost:3000). Verify UI changes in the browser
  with both a playlist link and a CSV import before calling them done.
- Before finishing a task, run: `pytest`, `npm test` and `ruff check .` (see COMMANDS.md).
- Do not edit `AGENTS.md` rules on your own initiative. Propose rule changes to the user first.
