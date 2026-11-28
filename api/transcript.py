"""Vercel function: GET /api/transcript?id=<video ID>&lang=<orig|sk|en|…>.

Response: ``Transcript`` JSON (see ytstats/models.py) or ``{"error": str}``.
"""

from http.server import BaseHTTPRequestHandler

from ytstats.http import query_params, respond
from ytstats.service import load_transcript


class handler(BaseHTTPRequestHandler):  # noqa: N801 - Vercel requires this exact name
    def do_GET(self) -> None:
        params = query_params(self.path)
        respond(self, lambda: load_transcript(params.get("id", ""), params.get("lang", "orig")))
