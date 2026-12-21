"""Serve this repo on http://127.0.0.1:8765/ (the preview is at /preview/) without browser caching,
so edits to the JavaScript modules show up on a normal reload."""

import functools
import http.server
import pathlib


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    root = pathlib.Path(__file__).resolve().parent.parent
    handler = functools.partial(NoCacheHandler, directory=str(root))
    with http.server.ThreadingHTTPServer(("127.0.0.1", 8765), handler) as server:
        server.serve_forever()
