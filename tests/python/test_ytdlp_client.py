from ytstats.ytdlp_client import parse_json3, pick_track


def track(code):
    return [{"ext": "vtt", "url": f"{code}.vtt"}, {"ext": "json3", "url": f"{code}.json3"}]


MANUAL = {"en-US": track("en-US"), "ru": track("ru"), "live_chat": track("live_chat")}
AUTOMATIC = {"en-orig": track("en-orig"), "en": track("en"), "sk": track("sk")}


def test_original_prefers_uploaded_captions_in_spoken_language():
    assert pick_track(MANUAL, AUTOMATIC, "orig") == ("en-US", False, "en-US.json3")


def test_original_falls_back_to_automatic_spoken_track():
    assert pick_track({}, AUTOMATIC, "orig") == ("en", True, "en-orig.json3")


def test_language_uses_uploaded_regional_variant_first():
    assert pick_track(MANUAL, AUTOMATIC, "en") == ("en-US", False, "en-US.json3")


def test_language_falls_back_to_machine_translation():
    assert pick_track(MANUAL, AUTOMATIC, "sk") == ("sk", True, "sk.json3")


def test_language_not_available():
    assert pick_track(MANUAL, AUTOMATIC, "de") is None


def test_parse_json3_joins_segments_and_skips_empty_events():
    payload = {"events": [
        {"tStartMs": 0, "segs": [{"utf8": "Hello"}, {"utf8": " world\n"}]},
        {"tStartMs": 1500, "segs": [{"utf8": "\n"}]},
        {"tStartMs": 2340},
        {"tStartMs": 3000, "segs": [{"utf8": "Bye."}]},
    ]}
    assert parse_json3(payload) == [{"t": 0.0, "text": "Hello world"}, {"t": 3.0, "text": "Bye."}]
