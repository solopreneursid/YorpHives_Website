import http.server,pathlib,sys
root=pathlib.Path(sys.argv[1]).resolve()
headers=[]
for line in (root/'_headers').read_text().splitlines():
    if line.startswith('  '):
        key,value=line.strip().split(':',1)
        headers.append((key,value.strip()))
class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(root),**kwargs)
    def end_headers(self):
        for key,value in headers:self.send_header(key,value)
        super().end_headers()
http.server.ThreadingHTTPServer(('127.0.0.1',8768),Handler).serve_forever()
