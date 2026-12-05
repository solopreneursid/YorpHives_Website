"""Split oversized immutable application engines; preserve their original URLs."""
import hashlib
import json
import pathlib

CHUNK_BYTES = 8 * 1024 * 1024
MAX_STATIC = 25 * 1024 * 1024
MAX_TOTAL = 512 * 1024 * 1024
ALLOWED = {".wasm", ".gz"}

def prepare_engines(site, report, revision):
    site = pathlib.Path(site).resolve()
    manifest = {}
    total = 0
    for relative in sorted(report["assetsOver25MiB"]):
        source = (site / relative).resolve()
        if not source.is_relative_to(site) or source.suffix not in ALLOWED:
            raise RuntimeError("Unexpected oversized asset: " + relative)
        length = source.stat().st_size
        total += length
        if total > MAX_TOTAL:
            raise RuntimeError("Preview engine budget exceeded")
        digest = hashlib.sha256()
        parts = []
        with source.open("rb") as f:
            while data := f.read(CHUNK_BYTES):
                digest.update(data)
                sha = hashlib.sha256(data).hexdigest()
                key = "engines/v1/" + sha
                path = "/__engine_parts/" + sha + ".bin"
                dest = site / path.lstrip("/")
                dest.parent.mkdir(parents=True, exist_ok=True)
                if not dest.exists():
                    dest.write_bytes(data)
                parts.append({"path": path, "key": key, "sha256": sha, "size": len(data)})
        if sum(p["size"] for p in parts) != length:
            raise RuntimeError("Engine split incomplete")
        manifest["/" + relative] = {"size": length, "sha256": digest.hexdigest(),
            "mime": "application/wasm" if source.suffix == ".wasm" else "application/gzip",
            "parts": parts}
        source.unlink()
    (site / "preview-engine-manifest.json").write_text(json.dumps({"revision": revision,
        "app": report["upstream"]["id"], "assets": manifest}, indent=2) + "\n")
    if manifest:
        worker = pathlib.Path(__file__).with_name("engine-worker.js").read_text()
        (site / "_worker.js").write_text("const ENGINES = " + json.dumps(manifest) + ";\n" + worker)
        (site / "_routes.json").write_text(json.dumps({"version": 1,
            "include": list(manifest), "exclude": []}) + "\n")
    else:
        (site / "_routes.json").unlink(missing_ok=True)
    oversized = [str(p.relative_to(site)) for p in site.rglob("*") if p.is_file() and p.stat().st_size > MAX_STATIC]
    if oversized:
        raise RuntimeError("Unsplit static assets: " + str(oversized))
    print("ENGINE DELIVERY READY", len(manifest), "engines,", total, "bytes", flush=True)
