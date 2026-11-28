"""Full playlist statistics through the official YouTube Data API v3.

Quota cost: 1 unit per 50 playlist items + 1 unit per 50 videos + 1 unit for the
playlist itself (about 5 units for a 100-video playlist; the free daily quota is 10 000).
"""

import json
import re
from collections.abc import Iterator
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import urlopen

from ytstats.chapters import parse_chapters
from ytstats.errors import InputError, UpstreamError
from ytstats.models import PlaylistResult, Video

_BASE = "https://www.googleapis.com/youtube/v3/"
_PAGE_SIZE = 50  # API maximum for playlistItems and videos
_MAX_ITEMS = 5000  # safety cap, keeps a single request well under the function timeout
_TIMEOUT_S = 20
_ISO_DURATION = re.compile(r"P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?")


def parse_iso_duration(value: str) -> int:
    """Convert an ISO 8601 duration to seconds. Example: ``"PT1H6M23S"`` -> ``3983``; unknown -> ``0``."""
    match = _ISO_DURATION.fullmatch(value)
    if not match:
        return 0
    days, hours, minutes, seconds = (int(x or 0) for x in match.groups())
    return days * 86400 + hours * 3600 + minutes * 60 + seconds


def _get(endpoint: str, api_key: str, **params: str | int) -> dict:
    """Call one Data API endpoint and return the decoded JSON body.

    Raises:
        InputError: The playlist does not exist or is private (HTTP 404).
        UpstreamError: Any other API or network failure (quota, invalid key, timeout).
    """
    url = f"{_BASE}{endpoint}?{urlencode({**params, 'key': api_key})}"
    try:
        with urlopen(url, timeout=_TIMEOUT_S) as response:
            return json.load(response)
    except HTTPError as err:
        if err.code == 404:
            raise InputError("The playlist does not exist or is private.") from err
        try:
            message = json.load(err)["error"]["message"]
        except (ValueError, KeyError):
            message = str(err)
        raise UpstreamError(f"YouTube API: {message}") from err
    except URLError as err:
        raise UpstreamError(f"YouTube API is unreachable: {err.reason}") from err


def _iter_video_ids(playlist_id: str, api_key: str) -> Iterator[str]:
    """Yield video IDs in playlist order, including IDs of private or deleted videos."""
    page_token = ""
    count = 0
    while count < _MAX_ITEMS:
        page = _get("playlistItems", api_key, part="contentDetails", playlistId=playlist_id,
                    maxResults=_PAGE_SIZE, pageToken=page_token)
        for item in page.get("items", []):
            count += 1
            yield item["contentDetails"]["videoId"]
        page_token = page.get("nextPageToken", "")
        if not page_token:
            return


def _fetch_details(video_ids: list[str], api_key: str) -> dict[str, dict]:
    """Return raw ``videos`` resources keyed by ID. Unavailable videos are absent from the result."""
    details: dict[str, dict] = {}
    for start in range(0, len(video_ids), _PAGE_SIZE):
        batch = ",".join(video_ids[start:start + _PAGE_SIZE])
        for item in _get("videos", api_key, part="snippet,contentDetails,statistics", id=batch).get("items", []):
            details[item["id"]] = item
    return details


def _optional_int(stats: dict, key: str) -> int | None:
    """Statistics are strings and are omitted when the owner hides them."""
    return int(stats[key]) if key in stats else None


def to_video(position: int, resource: dict) -> Video:
    """Map a raw ``videos`` resource to the public ``Video`` shape.

    Args:
        position: 1-based position in the playlist.
        resource: Item from ``videos.list`` with parts snippet, contentDetails, statistics.
    """
    snippet = resource["snippet"]
    content = resource["contentDetails"]
    stats = resource.get("statistics", {})
    return {
        "n": position,
        "id": resource["id"],
        "title": snippet["title"],
        "channel": snippet.get("channelTitle"),
        "duration": parse_iso_duration(content.get("duration", "")),
        "date": snippet.get("publishedAt", "")[:10] or None,
        "views": _optional_int(stats, "viewCount"),
        "likes": _optional_int(stats, "likeCount"),
        "comments": _optional_int(stats, "commentCount"),
        "tags": snippet.get("tags", []),
        "chapters": parse_chapters(snippet.get("description", "")),
        "hd": content.get("definition") == "hd",
        "captions": content.get("caption") == "true",
    }


def fetch_playlist(playlist_id: str, api_key: str) -> PlaylistResult:
    """Load playlist metadata and full statistics for every available video.

    Args:
        playlist_id: Validated playlist ID.
        api_key: YouTube Data API v3 key.

    Returns:
        ``PlaylistResult`` with ``source="api"``; videos keep their playlist position in ``n``.
    """
    items = _get("playlists", api_key, part="snippet", id=playlist_id).get("items", [])
    if not items:
        raise InputError("The playlist does not exist or is private.")
    info = items[0]["snippet"]

    video_ids = list(_iter_video_ids(playlist_id, api_key))
    details = _fetch_details(video_ids, api_key)
    videos = [to_video(n, details[vid]) for n, vid in enumerate(video_ids, 1) if vid in details]
    return {
        "source": "api",
        "playlist": {"id": playlist_id, "title": info.get("title"), "channel": info.get("channelTitle"),
                     "total": len(video_ids)},
        "videos": videos,
    }
