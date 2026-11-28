import pytest

from ytstats import youtube_api
from ytstats.errors import InputError
from ytstats.youtube_api import fetch_playlist, parse_iso_duration, to_video


@pytest.mark.parametrize(("value", "seconds"), [
    ("PT1H6M23S", 3983), ("PT45S", 45), ("PT12M", 720), ("P1DT2H", 93600), ("P0D", 0), ("garbage", 0),
])
def test_parse_iso_duration(value, seconds):
    assert parse_iso_duration(value) == seconds


RESOURCE = {
    "id": "Gv9_4yMHFhI",
    "snippet": {
        "title": "A Gentle Introduction to Machine Learning",
        "channelTitle": "StatQuest",
        "publishedAt": "2018-11-26T13:00:00Z",
        "description": "0:00 Intro\n0:35 Classification\n2:24 Regression",
        "tags": ["ML"],
    },
    "contentDetails": {"duration": "PT12M45S", "definition": "hd", "caption": "true"},
    "statistics": {"viewCount": "1811674", "likeCount": "27835"},
}


def test_to_video_maps_all_fields():
    video = to_video(3, RESOURCE)
    assert video == {
        "n": 3,
        "id": "Gv9_4yMHFhI",
        "title": "A Gentle Introduction to Machine Learning",
        "channel": "StatQuest",
        "duration": 765,
        "date": "2018-11-26",
        "views": 1811674,
        "likes": 27835,
        "comments": None,  # hidden by the owner
        "tags": ["ML"],
        "chapters": [
            {"t": 0, "title": "Intro"},
            {"t": 35, "title": "Classification"},
            {"t": 144, "title": "Regression"},
        ],
        "hd": True,
        "captions": True,
    }


def test_fetch_playlist_keeps_positions_and_skips_unavailable(monkeypatch):
    responses = {
        "playlists": {"items": [{"snippet": {"title": "ML", "channelTitle": "StatQuest"}}]},
        "playlistItems": {"items": [
            {"contentDetails": {"videoId": vid}} for vid in ("aaaaaaaaaaa", "deletedxxxx", "Gv9_4yMHFhI")
        ]},
        "videos": {"items": [{**RESOURCE, "id": "aaaaaaaaaaa"}, RESOURCE]},
    }
    monkeypatch.setattr(youtube_api, "_get", lambda endpoint, key, **params: responses[endpoint])

    result = fetch_playlist("PLxxxxxxxxxxxx", "key")

    assert result["source"] == "api"
    assert result["playlist"] == {"id": "PLxxxxxxxxxxxx", "title": "ML", "channel": "StatQuest", "total": 3}
    assert [v["n"] for v in result["videos"]] == [1, 3]


def test_fetch_playlist_unknown_playlist(monkeypatch):
    monkeypatch.setattr(youtube_api, "_get", lambda endpoint, key, **params: {"items": []})
    with pytest.raises(InputError):
        fetch_playlist("PLxxxxxxxxxxxx", "key")
