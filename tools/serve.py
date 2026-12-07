#!/usr/bin/env python3
"""Local server for testing on a phone, without stale files.

Same as `python3 -m http.server 8000 --bind 0.0.0.0`, but tells the browser not to keep copies
(Cache-Control: no-store). Phone browsers otherwise hold on to old JavaScript files for a while,
so a change can look like it didn't work.

Run from the project folder:
    python3 tools/serve.py          # port 8000
    python3 tools/serve.py 8080     # another port
Then open http://<the Mac's IP>:8000 on the phone.
"""
import http.server
import os
import socketserver
import sys

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # the project folder


class NoCache(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Expires", "0")
        super().end_headers()


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


if __name__ == "__main__":
    with Server(("0.0.0.0", PORT), NoCache) as httpd:
        print(f"Serving {ROOT} at http://0.0.0.0:{PORT} (no caching). Ctrl+C to stop.")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass
