"""One-shot verification of the exact isolated preview deployments."""
import hashlib, json, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

TARGETS = [
 ("bentopdf","https://review-bentopdf.yorphives-freemium-review.pages.dev","8dc2c7de122509b97f939a99a9faf8711be92298"),
 ("vert","https://review-vert.yorphives-freemium-review.pages.dev","d13eeb75060d83220a71f29bc6fa02c0a4c1c739"),
 ("squoosh","https://review-squoosh.yorphives-freemium-review.pages.dev",None),
 ("launcher","https://preview-borrowed-tool-integr.yorphives-v1-review.pages.dev",None),
]
def request(url, **headers):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent":"YorpHives-Preview-Verification/1", **headers}), timeout=60)

def verify(target):
    name, origin, revision = target
    error = None
    manifest = None
    for attempt in range(20):
        try:
            with request(origin + ("/freemium-preview/" if name == "launcher" else "/review.html")) as res:
                text = res.read(2000000).decode("utf8")
                assert res.status == 200
                assert ("Cloned tool previews" if name == "launcher" else "YorpHives upstream application review") in text
            if revision:
                with request(origin + "/preview-engine-manifest.json") as res:
                    manifest = json.load(res)
                assert manifest["revision"] == revision and manifest["app"] == name and manifest["assets"]
            break
        except Exception as e:
            error = e
            if attempt == 19:
                raise RuntimeError(f"{name}: correct preview not accessible: {error}") from e
            time.sleep(15)
    print("HTTP PREVIEW VERIFIED", name, origin, flush=True)
    if manifest:
        for path, info in manifest["assets"].items():
            assert path.startswith("/") and not path.startswith("//")
            with request(origin+path, Range="bytes=0-31") as res:
                assert res.status == 206
                assert res.headers.get("Content-Range") == "bytes 0-31/"+str(info["size"])
                assert len(res.read()) == 32
            sha = hashlib.sha256()
            count = 0
            with request(origin + path) as res:
                assert res.status == 200 and res.headers.get("X-Yorp-Engine-Delivery") == "r2-read-through"
                while data := res.read(1024*1024):
                    count += len(data)
                    sha.update(data)
                assert count == info["size"] and sha.hexdigest() == info["sha256"], path
            print("ENGINE SHA256 VERIFIED", name, path, count, flush=True)
    return name

with ThreadPoolExecutor(max_workers=4) as pool:
    futures = [pool.submit(verify,t) for t in TARGETS]
    failures = []
    for future in futures:
        try:
            future.result()
        except Exception as e:
            failures.append(str(e))
    if failures:
        raise SystemExit("\n".join(failures))
print("ALL PREVIEW HTTP AND ENGINE CHECKS PASSED",flush=True)
