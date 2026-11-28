"""Local development server that mirrors the Vercel layout without the Vercel CLI.

    python scripts/dev_server.py            -> http://localhost:3000
    PORT=8080 python scripts/dev_server.py

* ``/api/<name>`` runs ``api/<name>.py``'s ``handler.do_GET`` (same code as on Vercel).
* Everything else is served from ``public/``.
* Variables from ``.env`` in the project root are loaded into the environment.
"""

import importlib.util
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))  # Vercel runs functions from the project root; do the same here


def load_dotenv(path: Path) -> None:
    """Copy ``KEY=value`` lines from ``path`` into ``os.environ`` without overriding existing values."""
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        key, sep, value = line.partition("=")
        if sep and not key.strip().startswith("#"):
            os.environ.setdefault(key.strip(), value.strip().strip('"'))


def load_function(name: str):
    """Import ``api/<name>.py`` and return its ``handler`` class, or ``None`` if it does not exist."""
    path = ROOT / "api" / f"{name}.py"
    if not name.isidentifier() or not path.exists():
        return None
    spec = importlib.util.spec_from_file_location(f"api_{name}", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.handler


class DevServer(ThreadingHTTPServer):
    # On Windows SO_REUSEADDR lets several servers bind the same port, and requests then reach
    # an arbitrary (often stale) one. Keep it only where it means "reuse a port in TIME_WAIT".
    allow_reuse_address = sys.platform != "win32"


class DevHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT / "public"), **kwargs)

    def do_GET(self) -> None:
        if not self.path.startswith("/api/"):
            return super().do_GET()
        function = load_function(self.path[len("/api/"):].split("?")[0].strip("/"))
        if function is None:
            return self.send_error(404)
        return function.do_GET(self)


if __name__ == "__main__":
    load_dotenv(ROOT / ".env")
    port = int(os.environ.get("PORT", "3000"))
    mode = "YouTube Data API" if os.environ.get("YT_API_KEY") else "basic mode (no YT_API_KEY)"
    try:
        server = DevServer(("127.0.0.1", port), DevHandler)
    except OSError:
        sys.exit(f"Port {port} is already in use. Stop the other server or run with PORT=<other port>.")
    print(f"http://localhost:{port}  ·  {mode}  ·  Ctrl+C to stop")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("Server stopped.")
    finally:
        server.server_close()
