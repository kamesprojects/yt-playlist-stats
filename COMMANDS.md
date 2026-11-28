# Commands

## Clone

```
git clone https://github.com/kamesprojects/yt-playlist-stats.git
cd yt-playlist-stats
```

## Setup (once)

Windows (PowerShell):

```
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
copy .env.example .env
```

macOS / Linux:

```
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env
```

## Run locally

```
python scripts/dev_server.py
```

## Test and lint

```
pytest
```

```
npm test
```

```
ruff check .
```

```
ruff check . --fix
```

```
ruff format .
```

## Update dependencies

```
pip install -U -r requirements-dev.txt
```

```
pip install -U yt-dlp
```

## Deploy (Vercel CLI, optional; Git import works without it)

```
npm i -g vercel
vercel login
vercel link
vercel env add YT_API_KEY
vercel
vercel --prod
```

## Git

```
git pull
git checkout -b feat/<name>
git add -A
git commit -m "feat: <what changed>"
git push -u origin HEAD
```
