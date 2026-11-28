"""Use cases exposed by the HTTP layer. Validates input and picks the data source."""

from ytstats import youtube_api, ytdlp_client
from ytstats.ids import parse_playlist_id, validate_lang, validate_video_id
from ytstats.models import PlaylistResult, Transcript


def load_playlist(url: str, api_key: str | None) -> PlaylistResult:
    """Return statistics for the playlist referenced by ``url``.

    Args:
        url: Playlist URL or bare playlist ID, as typed by the user.
        api_key: YouTube Data API key; when empty, falls back to yt-dlp basic mode.
    """
    playlist_id = parse_playlist_id(url)
    if api_key:
        return youtube_api.fetch_playlist(playlist_id, api_key)
    return ytdlp_client.fetch_playlist_basic(playlist_id)


def load_transcript(video_id: str, lang: str) -> Transcript:
    """Return the transcript of ``video_id`` in ``lang`` (``"orig"`` = spoken language)."""
    return ytdlp_client.fetch_transcript(validate_video_id(video_id), validate_lang(lang))
