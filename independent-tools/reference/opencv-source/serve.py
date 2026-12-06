from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
import sys
root=Path(sys.argv[1]).resolve()
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*a,**k):super().__init__(*a,directory=str(root),**k)
    def end_headers(self):
        self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; img-src 'self' blob:; worker-src 'self'; object-src 'none'; base-uri 'none'")
        super().end_headers()
ThreadingHTTPServer(('127.0.0.1',8771),Handler).serve_forever()
