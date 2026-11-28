import pytest

from ytstats.errors import InputError
from ytstats.ids import parse_playlist_id, validate_lang, validate_video_id

PLAYLIST = "PLblh5JKOoLUICTaGLRoHQDuF_7q2GfuJF"


@pytest.mark.parametrize("text", [
    PLAYLIST,
    f"https://youtube.com/playlist?list={PLAYLIST}&si=abc",
    f"https://www.youtube.com/watch?v=Gv9_4yMHFhI&list={PLAYLIST}&index=2",
    f"  https://m.youtube.com/playlist?list={PLAYLIST}  ",
])
def test_parse_playlist_id_accepts_urls_and_bare_ids(text):
    assert parse_playlist_id(text) == PLAYLIST


@pytest.mark.parametrize("text", ["", "https://youtube.com/watch?v=Gv9_4yMHFhI", "list=short", "not a url"])
def test_parse_playlist_id_rejects_input_without_playlist(text):
    with pytest.raises(InputError):
        parse_playlist_id(text)


def test_validate_video_id():
    assert validate_video_id("Gv9_4yMHFhI") == "Gv9_4yMHFhI"
    with pytest.raises(InputError):
        validate_video_id("../etc")


@pytest.mark.parametrize("lang", ["orig", "en", "sk", "en-US", "pt-BR"])
def test_validate_lang_accepts(lang):
    assert validate_lang(lang) == lang


@pytest.mark.parametrize("lang", ["", "x", "english", "en_US", "en-US;drop"])
def test_validate_lang_rejects(lang):
    with pytest.raises(InputError):
        validate_lang(lang)
