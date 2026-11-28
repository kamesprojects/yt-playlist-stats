"""JSON shapes returned by the API. They are the contract with ``public/js/model.js``."""

from typing import Literal, TypedDict


class Chapter(TypedDict):
    t: int  # start offset in seconds
    title: str


class Video(TypedDict):
    n: int  # 1-based position in the playlist (gaps = unavailable videos)
    id: str
    title: str
    channel: str | None
    duration: int  # seconds
    date: str | None  # upload date, ISO "YYYY-MM-DD"
    views: int | None
    likes: int | None
    comments: int | None
    tags: list[str]
    chapters: list[Chapter]
    hd: bool | None
    captions: bool | None  # True when the video has uploaded (non-automatic) captions


class PlaylistInfo(TypedDict):
    id: str
    title: str | None
    channel: str | None
    total: int  # items in the playlist, including unavailable ones


class PlaylistResult(TypedDict):
    source: Literal["api", "basic"]  # "api" = YouTube Data API, "basic" = yt-dlp fallback
    playlist: PlaylistInfo
    videos: list[Video]


class Segment(TypedDict):
    t: float  # start offset in seconds
    text: str


class Transcript(TypedDict):
    id: str
    lang: str | None  # language code of the delivered track, None when nothing was found
    auto: bool | None  # True for automatic (speech recognition or machine-translated) captions
    segments: list[Segment]
