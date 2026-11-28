from ytstats.chapters import clock_to_seconds, parse_chapters


def test_clock_to_seconds():
    assert clock_to_seconds("0:00") == 0
    assert clock_to_seconds("12:30") == 750
    assert clock_to_seconds("1:02:03") == 3723


def test_parse_chapters_supports_common_formats():
    description = "Intro text\n0:00 Awesome song\n(0:35) - Classification\n[2:24] | Regression\n1:02:03 End\nThanks!"
    assert parse_chapters(description) == [
        {"t": 0, "title": "Awesome song"},
        {"t": 35, "title": "Classification"},
        {"t": 144, "title": "Regression"},
        {"t": 3723, "title": "End"},
    ]


def test_parse_chapters_requires_zero_start():
    assert parse_chapters("0:10 A\n0:20 B\n0:30 C") == []


def test_parse_chapters_requires_three_entries():
    assert parse_chapters("0:00 A\n0:20 B") == []


def test_parse_chapters_empty_description():
    assert parse_chapters("") == []
