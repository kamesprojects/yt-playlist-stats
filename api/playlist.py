"""Vercel function: GET /api/playlist?url=<playlist URL or ID>.

Response: ``PlaylistResult`` JSON (see ytstats/models.py) or ``{"error": str}``.
Uses the YouTube Data API when the ``YT_API_KEY`` environment variable is set.
"""

import os
from http.server import BaseHTTPRequestHandler

from ytstats.http import query_params, respond
from ytstats.service import load_playlist


class handler(BaseHTTPRequestHandler):  # noqa: N801 - Vercel requires this exact name
    def do_GET(self) -> None:
        params = query_params(self.path)
        respond(self, lambda: load_playlist(params.get("url", ""), os.environ.get("YT_API_KEY")))
