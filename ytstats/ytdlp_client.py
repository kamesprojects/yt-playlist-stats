"""yt-dlp based access: basic playlist data (no API key) and transcripts.

YouTube rate-limits and sometimes blocks datacenter IPs (Vercel included), so
callers must expect ``UpstreamError`` here more often than from the Data API.
"""

import json
from collections.abc import Iterator
from contextlib import contextmanager

from yt_dlp import YoutubeDL
from yt_dlp.networking.exceptions import RequestError
from yt_dlp.utils import DownloadError

from ytstats.errors import UpstreamError
from ytstats.models import PlaylistResult, Segment, Transcript

_BASE_OPTIONS = {"quiet": True, "no_warnings": True, "skip_download": True}
_ORIGINAL = "orig"
_ORIG_SUFFIX = "-orig"  # yt-dlp marks the auto-generated track in the spoken language this way

Tracks = dict[str, list[dict]]  # language code -> available formats of that caption track


def _explain(err: Exception) -> str:
    """Turn a yt-dlp failure into a short, user-facing reason."""
    text = str(err)
    if "429" in text:
        return "YouTube is rate-limiting requests (429). Try again later; translations are limited the most."
    if "Sign in" in text or "bot" in text:
        return "YouTube blocked the request from this server (bot protection)."
    return text


@contextmanager
def _ydl(**options) -> Iterator[YoutubeDL]:
    """Open a quiet YoutubeDL instance and convert extraction and network errors to ``UpstreamError``."""
    try:
        with YoutubeDL({**_BASE_OPTIONS, **options}) as ydl:
            yield ydl
    except (DownloadError, RequestError) as err:
        raise UpstreamError(_explain(err)) from err


def fetch_playlist_basic(playlist_id: str) -> PlaylistResult:
    """Load titles, durations and view counts without an API key.

    Args:
        playlist_id: Validated playlist ID.

    Returns:
        ``PlaylistResult`` with ``source="basic"``; fields yt-dlp cannot provide in flat mode are ``None``/empty.
    """
    with _ydl(extract_flat="in_playlist") as ydl:
        info = ydl.extract_info(f"https://www.youtube.com/playlist?list={playlist_id}", download=False)
    entries = [e for e in info.get("entries") or [] if e]
    videos = [
        {
            "n": n,
            "id": e["id"],
            "title": e.get("title"),
            "channel": e.get("channel") or e.get("uploader"),
            "duration": int(e["duration"]),
            "date": None,
            "views": e.get("view_count"),
            "likes": None,
            "comments": None,
            "tags": [],
            "chapters": [],
            "hd": None,
            "captions": None,
        }
        for n, e in enumerate(entries, 1)
        if e.get("duration")  # private and deleted videos have no duration
    ]
    return {
        "source": "basic",
        "playlist": {"id": playlist_id, "title": info.get("title"),
                     "channel": info.get("channel") or info.get("uploader"), "total": len(entries)},
        "videos": videos,
    }


def _json3_url(formats: list[dict]) -> str | None:
    """Return the URL of the ``json3`` variant of a caption track, if present."""
    return next((f["url"] for f in formats if f.get("ext") == "json3"), None)


def pick_track(manual: Tracks, automatic: Tracks, lang: str) -> tuple[str, bool, str] | None:
    """Choose the best caption track for ``lang``.

    Preference for ``lang="orig"``: uploaded captions in the spoken language, then any
    uploaded captions, then automatic captions in the spoken language.
    For a concrete language: uploaded captions in it, then YouTube's machine translation.

    Args:
        manual: ``info["subtitles"]`` from yt-dlp (uploaded captions).
        automatic: ``info["automatic_captions"]`` from yt-dlp (speech recognition + translations).
        lang: ``"orig"`` or a language code such as ``"sk"``.

    Returns:
        ``(language code, is_automatic, json3 URL)`` or ``None`` when nothing matches.
    """
    def first(tracks: Tracks, codes: list[str], auto: bool) -> tuple[str, bool, str] | None:
        for code in codes:
            url = _json3_url(tracks.get(code, []))
            if url:
                return code.removesuffix(_ORIG_SUFFIX), auto, url
        return None

    if lang != _ORIGINAL:
        regional = [code for code in manual if code.startswith(f"{lang}-")]
        return first(manual, [lang, *regional], False) or first(automatic, [lang], True)

    spoken_tracks = [code for code in automatic if code.endswith(_ORIG_SUFFIX)]
    spoken = spoken_tracks[0].removesuffix(_ORIG_SUFFIX) if spoken_tracks else "en"
    same_language = [code for code in manual if code.split("-")[0] == spoken.split("-")[0]]
    any_manual = [code for code in manual if code != "live_chat"]
    return first(manual, same_language + any_manual, False) or first(automatic, [*spoken_tracks, spoken], True)


def parse_json3(payload: dict) -> list[Segment]:
    """Convert a YouTube ``json3`` caption document to ordered text segments."""
    segments: list[Segment] = []
    for event in payload.get("events", []):
        text = "".join(s.get("utf8", "") for s in event.get("segs") or []).replace("\n", " ").strip()
        if text:
            segments.append({"t": round(event.get("tStartMs", 0) / 1000, 1), "text": text})
    return segments


def fetch_transcript(video_id: str, lang: str) -> Transcript:
    """Download the transcript of one video.

    Args:
        video_id: Validated 11-character video ID.
        lang: ``"orig"`` or a language code; see ``pick_track``.

    Returns:
        ``Transcript``; ``segments`` is empty and ``lang`` is ``None`` when no track matches.
    """
    with _ydl() as ydl:
        info = ydl.extract_info(f"https://www.youtube.com/watch?v={video_id}", download=False)
        track = pick_track(info.get("subtitles") or {}, info.get("automatic_captions") or {}, lang)
        if track is None:
            return {"id": video_id, "lang": None, "auto": None, "segments": []}
        code, auto, url = track
        payload = json.loads(ydl.urlopen(url).read())
    return {"id": video_id, "lang": code, "auto": auto, "segments": parse_json3(payload)}
