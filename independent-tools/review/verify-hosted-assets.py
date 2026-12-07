"""Read-only exact-byte verification of every publicly served preview asset."""
import argparse
import concurrent.futures
import hashlib
import json
from pathlib import Path, PurePosixPath
import time
import urllib.error
import urllib.parse
import urllib.request

EXCLUDED = {"_headers", "_redirects"}
ALLOWED_ORIGIN = "https://review-independent-tools.yorphives-freemium-review.pages.dev"

def paths_for(path):
    if path == "index.html":
        return "/", {"/", "/index.html"}
    if path.endswith("/index.html"):
        base = "/" + path[:-len("index.html")]
        return base, {base, base.rstrip("/"), "/" + path}
    full = "/" + path
    return full, {full, full[:-5]} if full.endswith(".html") else {full}

def verify(root, origin):
    root = Path(root).resolve()
    origin = origin.rstrip("/")
    parsed = urllib.parse.urlsplit(origin)
    if origin != ALLOWED_ORIGIN and not (parsed.scheme == "http" and parsed.hostname == "127.0.0.1" and not parsed.path and not parsed.query and not parsed.fragment and not parsed.username):
        raise ValueError("Only the isolated preview alias or loopback test server is permitted")
    manifest = json.loads((root / "release-manifest.json").read_text())
    assets = []
    for item in manifest["files"]:
        name = item["path"]
        path = PurePosixPath(name)
        if path.is_absolute() or ".." in path.parts or str(path) != name:
            raise ValueError("Unsafe manifest path: " + name)
        if name in EXCLUDED:
            continue
        local = root / name
        if not local.resolve().is_relative_to(root):
            raise ValueError("Unsafe local asset: " + name)
        data = local.read_bytes()
        if len(data) != item["bytes"] or hashlib.sha256(data).hexdigest() != item["sha256"]:
            raise ValueError("Local artifact mismatch: " + name)
        assets.append(item)

    def check(item):
        name = item["path"]
        target, allowed = paths_for(name)
        def valid(url):
            u = urllib.parse.urlsplit(url)
            return u.scheme + "://" + u.netloc == origin and urllib.parse.unquote(u.path) in allowed and not u.query and not u.fragment
        class StrictRedirect(urllib.request.HTTPRedirectHandler):
            def redirect_request(self, req, fp, code, msg, headers, newurl):
                if not valid(newurl):
                    raise ValueError("Unexpected redirect: " + newurl)
                return super().redirect_request(req, fp, code, msg, headers, newurl)
        opener = urllib.request.build_opener(StrictRedirect())
        url = origin + urllib.parse.quote(target, safe="/")
        for attempt in range(2):
            try:
                req = urllib.request.Request(url, headers={"Accept-Encoding": "identity", "Cache-Control": "no-cache", "User-Agent": "YorpHives-review-asset-verification/1.0"})
                with opener.open(req, timeout=15) as r:
                    if r.status != 200 or not valid(r.url):
                        raise ValueError("Unexpected response URL or HTTP status")
                    data = r.read(item["bytes"] + 1)
                    if len(data) != item["bytes"] or hashlib.sha256(data).hexdigest() != item["sha256"]:
                        raise ValueError(f"Asset mismatch: expected {item['bytes']} bytes; received {'at least ' if len(data)>item['bytes'] else ''}{len(data)}")
                    if "noindex" not in r.headers.get("X-Robots-Tag", "").lower():
                        raise ValueError("Missing preview noindex header")
                    return {"path": name, "bytes": len(data), "sha256": item["sha256"], "verified": True}
            except urllib.error.HTTPError as e:
                if attempt or (e.code != 429 and e.code < 500):
                    return {"path": name, "verified": False, "error": f"HTTP {e.code}"}
            except (OSError, TimeoutError) as e:
                if attempt:
                    return {"path": name, "verified": False, "error": str(e)[:300]}
            except ValueError as e:
                return {"path": name, "verified": False, "error": str(e)[:300]}
            time.sleep(0.5)
        raise RuntimeError("Unreachable")

    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(check, assets))
    return {"revision": manifest["revision"], "origin": origin, "verified": sum(x["verified"] for x in results), "total": len(results), "assets": results}

def main():
    p = argparse.ArgumentParser()
    p.add_argument("artifact")
    p.add_argument("origin")
    p.add_argument("report")
    a = p.parse_args()
    report = verify(a.artifact, a.origin)
    Path(a.report).write_text(json.dumps(report, indent=2))
    for x in report["assets"]:
        if not x["verified"]:
            print("HOSTED ASSET FAILURE", x["path"], x["error"], flush=True)
    print("HOSTED ASSET INTEGRITY", report["verified"], "/", report["total"], flush=True)
    if report["verified"] != report["total"]:
        raise SystemExit(1)

if __name__ == "__main__":
    main()
