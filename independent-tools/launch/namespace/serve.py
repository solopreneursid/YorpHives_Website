# Loopback-only rehearsal. Outside the namespace, never serve candidate bytes.
import http.server,pathlib,sys,urllib.parse
root=pathlib.Path(sys.argv[1]).resolve()
scope='/free-tools-next/'
headers=[]
for line in (root/'free-tools-next'/'_headers').read_text().splitlines():
    if line.startswith('  '):
        key,value=line.strip().split(':',1)
        headers.append((key,value.strip()))
class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(root),**kwargs)
    def allowed(self):
        path=urllib.parse.urlsplit(self.path).path
        return path.startswith(scope) and '%' not in path and not any(x in ('.','..') for x in path.split('/')) and '\\' not in path
    def do_GET(self):
        if not self.allowed():self.send_error(404);return
        super().do_GET()
    def do_HEAD(self):
        if not self.allowed():self.send_error(404);return
        super().do_HEAD()
    def do_POST(self):self.send_error(405)
    def list_directory(self,path):self.send_error(404);return None
    def end_headers(self):
        for key,value in headers:self.send_header(key,value)
        super().end_headers()
http.server.ThreadingHTTPServer(('127.0.0.1',8769),Handler).serve_forever()
