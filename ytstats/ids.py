"""Parsing and validation of YouTube identifiers and language codes."""

import re
from urllib.parse import parse_qs, urlparse

from ytstats.errors import InputError

_PLAYLIST_ID = re.compile(r"[A-Za-z0-9_-]{12,64}")
_VIDEO_ID = re.compile(r"[A-Za-z0-9_-]{11}")
_LANG = re.compile(r"orig|[A-Za-z]{2,3}(-[A-Za-z0-9]{2,4})?")


def parse_playlist_id(text: str) -> str:
    """Extract a playlist ID from a playlist URL, a watch URL with ``list=``, or a bare ID.

    Args:
        text: User input, e.g. ``https://youtube.com/playlist?list=PL...&si=...``.

    Returns:
        The playlist ID, e.g. ``PLblh5JKOoLUICTaGLRoHQDuF_7q2GfuJF``.

    Raises:
        InputError: No valid playlist ID was found.
    """
    text = text.strip()
    if _PLAYLIST_ID.fullmatch(text):
        return text
    candidate = parse_qs(urlparse(text).query).get("list", [""])[0]
    if not _PLAYLIST_ID.fullmatch(candidate):
        raise InputError("The link does not contain a playlist ID (list=…).")
    return candidate


def validate_video_id(video_id: str) -> str:
    """Return ``video_id`` unchanged if it is an 11-character YouTube ID, else raise InputError."""
    if not _VIDEO_ID.fullmatch(video_id):
        raise InputError("Invalid video ID.")
    return video_id


def validate_lang(lang: str) -> str:
    """Return ``lang`` if it is ``orig`` or a BCP-47-like code (``en``, ``en-US``), else raise InputError."""
    if not _LANG.fullmatch(lang):
        raise InputError("Invalid language code.")
    return lang
