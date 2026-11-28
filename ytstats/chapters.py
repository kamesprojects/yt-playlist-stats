"""Chapter extraction from video descriptions, following YouTube's own rules."""

import re

from ytstats.models import Chapter

# "0:00 Intro", "(1:02:03) - Part", "[12:30] | Summary"
_LINE = re.compile(r"^\s*[\[(]?((?:\d{1,2}:)?\d{1,2}:\d{2})[\])]?\s*[-–—:|]?\s*(.+?)\s*$")
_MIN_CHAPTERS = 3


def clock_to_seconds(clock: str) -> int:
    """Convert ``"m:ss"`` or ``"h:mm:ss"`` to seconds. Example: ``"1:02:03"`` -> ``3723``."""
    seconds = 0
    for part in clock.split(":"):
        seconds = seconds * 60 + int(part)
    return seconds


def parse_chapters(description: str) -> list[Chapter]:
    """Return the chapters YouTube would show for ``description``.

    YouTube only creates chapters when the first timestamp is ``0:00`` and there are
    at least three of them; otherwise the timestamps are ordinary text.

    Args:
        description: Full video description.

    Returns:
        Chapters in description order, or an empty list.
    """
    chapters: list[Chapter] = []
    for line in description.splitlines():
        match = _LINE.match(line)
        if match:
            chapters.append({"t": clock_to_seconds(match.group(1)), "title": match.group(2)})
    if len(chapters) < _MIN_CHAPTERS or chapters[0]["t"] != 0:
        return []
    return chapters
