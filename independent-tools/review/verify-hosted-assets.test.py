import hashlib
import http.server
import importlib.util
import json
from pathlib import Path
import tempfile
import threading
import unittest

spec = importlib.util.spec_from_file_location("audit", Path(__file__).with_name("verify-hosted-assets.py"))
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)

class HostedAuditTests(unittest.TestCase):
    def test_exact_bytes_and_fallback(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            data = b"copyright notice\n"
            path = "notices/packages/base64-js/LICENSE.txt"
            (root / path).parent.mkdir(parents=True)
            (root / path).write_bytes(data)
            (root / "release-manifest.json").write_text(json.dumps({"revision":"fixture","files":[{"path":path,"bytes":len(data),"sha256":hashlib.sha256(data).hexdigest()}]}))
            class Handler(http.server.BaseHTTPRequestHandler):
                fallback = False
                def do_GET(self):
                    self.send_response(200)
                    self.send_header("X-Robots-Tag", "noindex, nofollow")
                    self.end_headers()
                    self.wfile.write(b"<html>fallback</html>" if self.fallback else data)
                def log_message(self, *args):
                    pass
            with http.server.ThreadingHTTPServer(("127.0.0.1",0),Handler) as server:
                thread=threading.Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    origin=f"http://127.0.0.1:{server.server_port}"
                    self.assertEqual(audit.verify(root, origin)["verified"],1)
                    Handler.fallback=True
                    self.assertEqual(audit.verify(root, origin)["verified"],0)
                finally:
                    server.shutdown()
                    thread.join()
    def test_routes(self):
        self.assertEqual(audit.paths_for("index.html")[0],"/")
        self.assertIn("/tools/pdf",audit.paths_for("tools/pdf/index.html")[1])
        self.assertIn("/notices",audit.paths_for("notices.html")[1])
        self.assertEqual(audit.paths_for("notices/packages/base64-js/LICENSE.txt")[1],{"/notices/packages/base64-js/LICENSE.txt"})

if __name__ == "__main__":
    unittest.main()
