"""Local test server: python serve.py [port]

The same as "python -m http.server", but always sends .js files with the right
type. On some Windows computers the plain command sends them as text/plain, and
then the browser refuses to run them. GitHub Pages does not need this file.
"""
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".svg": "image/svg+xml",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")  # always show the latest edit
        super().end_headers()


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    print(f"http://localhost:{port}", flush=True)
    ThreadingHTTPServer(("", port), Handler).serve_forever()
