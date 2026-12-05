#!/usr/bin/env python3
"""Acquire exact upstream source snapshots; never execute upstream code."""
import hashlib
import json
import pathlib
import re
import subprocess
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent
manifest = json.loads((ROOT / "upstreams.json").read_text(encoding="utf-8"))
out = ROOT / "source-snapshots"
out.mkdir(exist_ok=True)

def git(*args, cwd=None, stdout=None):
    return subprocess.run(["git", "-c", "core.hooksPath=/dev/null", *args],
                          cwd=cwd, stdout=stdout, check=True, timeout=180)

def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()

reports = []
for item in manifest["upstreams"]:
    name, repo, sha = item["id"], item["repository"], item["sha"]
    if not re.fullmatch(r"[a-z0-9-]+", name) or not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repo) or not re.fullmatch(r"[0-9a-f]{40}", sha):
        raise ValueError("Invalid pinned upstream")
    with tempfile.TemporaryDirectory(prefix="yorp-upstream-") as temp:
        git("init", "--quiet", temp)
        git("remote", "add", "origin", "https://github.com/" + repo + ".git", cwd=temp)
        git("fetch", "--quiet", "--depth=1", "--no-tags", "origin", sha, cwd=temp)
        actual = subprocess.check_output(["git", "rev-parse", "FETCH_HEAD"], cwd=temp, text=True).strip()
        if actual != sha:
            raise RuntimeError("Upstream revision mismatch: " + name)
        files = subprocess.check_output(["git", "ls-tree", "-r", "--name-only", sha], cwd=temp, text=True).splitlines()
        licenses = [p for p in files if "/" not in p and p.upper().startswith(("LICENSE", "COPYING", "NOTICE"))]
        if not licenses:
            raise RuntimeError("Missing root license: " + name)
        archive = out / (name + "-" + sha[:12] + ".tar.gz")
        with archive.open("wb") as stream:
            git("archive", "--format=tar.gz", "--prefix=" + name + "/", sha, cwd=temp, stdout=stream)
        reports.append({"id": name, "repository": repo, "revision": actual, "declaredLicense": item["license"],
                        "licenseFiles": licenses, "archive": archive.name, "bytes": archive.stat().st_size,
                        "sha256": digest(archive), "submodulesRequireReview": ".gitmodules" in files,
                        "qualification": "source-acquired-not-built-or-approved"})
        print("SOURCE ACQUIRED:", name, actual, archive.stat().st_size, flush=True)
(out / "evidence.json").write_text(json.dumps(reports, indent=2) + "\n", encoding="utf-8")
