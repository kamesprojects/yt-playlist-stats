import io
import json

import pytest

from ytstats.errors import InputError, UpstreamError
from ytstats.http import query_params, respond


class FakeHandler:
    """Records what ``respond`` writes, like BaseHTTPRequestHandler would."""

    path = "/api/test"

    def __init__(self):
        self.status = None
        self.headers = {}
        self.wfile = io.BytesIO()

    def send_response(self, status):
        self.status = status

    def send_header(self, key, value):
        self.headers[key] = value

    def end_headers(self):
        pass

    def body(self):
        return json.loads(self.wfile.getvalue())


def test_query_params_takes_first_value():
    assert query_params("/api/x?url=a%26b&url=c&lang=sk") == {"url": "a&b", "lang": "sk"}


def test_respond_success():
    handler = FakeHandler()
    respond(handler, lambda: {"ok": "ľ"})
    assert handler.status == 200
    assert handler.body() == {"ok": "ľ"}
    assert handler.headers["Cache-Control"] == "no-store"


@pytest.mark.parametrize(("error", "status"), [(InputError("bad"), 400), (UpstreamError("down"), 502)])
def test_respond_maps_domain_errors(error, status):
    def fail():
        raise error

    handler = FakeHandler()
    respond(handler, fail)
    assert handler.status == status
    assert handler.body() == {"error": str(error)}


def test_respond_hides_unexpected_errors():
    def fail():
        raise KeyError("secret detail")

    handler = FakeHandler()
    respond(handler, fail)
    assert handler.status == 500
    assert "secret" not in handler.body()["error"]
