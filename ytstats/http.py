"""Shared HTTP plumbing for the ``BaseHTTPRequestHandler`` entrypoints in ``api/``."""

import json
import logging
from collections.abc import Callable
from http.server import BaseHTTPRequestHandler
from urllib.parse import parse_qs, urlparse

from ytstats.errors import InputError, UpstreamError

log = logging.getLogger(__name__)


def query_params(path: str) -> dict[str, str]:
    """Return the first value of every query parameter in ``path``. Example: ``"/x?a=1"`` -> ``{"a": "1"}``."""
    return {key: values[0] for key, values in parse_qs(urlparse(path).query).items()}


def respond(handler: BaseHTTPRequestHandler, produce: Callable[[], object]) -> None:
    """Run ``produce`` and write its result as a JSON response.

    Domain errors become ``{"error": message}`` with status 400 (InputError) or
    502 (UpstreamError). Anything else is logged and returned as a generic 500.
    Responses are never cached, because the app promises not to store anything.

    Args:
        handler: The active request handler (Vercel or the local dev server).
        produce: Zero-argument callable returning a JSON-serialisable body.
    """
    try:
        status, body = 200, produce()
    except InputError as err:
        status, body = 400, {"error": str(err)}
    except UpstreamError as err:
        status, body = 502, {"error": str(err)}
    except Exception:
        log.exception("Unhandled error for %s", handler.path)
        status, body = 500, {"error": "Unexpected server error."}

    data = json.dumps(body, ensure_ascii=False).encode()
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("Content-Length", str(len(data)))
    handler.end_headers()
    handler.wfile.write(data)
