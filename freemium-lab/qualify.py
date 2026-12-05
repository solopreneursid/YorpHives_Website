"""Reproduce upstream builds in isolated CI; no credentials or deployment."""
import json, os, pathlib, shutil, subprocess, sys, tempfile
ROOT = pathlib.Path(__file__).resolve().parent
manifest = json.loads((ROOT / "upstreams.json").read_text())
item = next(x for x in manifest["upstreams"] if x["id"] == sys.argv[1])
name = item["id"]
dest = ROOT / "qualification" / name
dest.mkdir(parents=True, exist_ok=True)
report = {"upstream": item, "build": "not-run", "licenseReview": "pending",
          "productionApproved": False, "dependencyAudit": "not-run", "browserQuality": "pending"}
def write():
    (dest / "report.json").write_text(json.dumps(report, indent=2) + "\n")
def run(args, cwd, timeout=600, **kwargs):
    print("+", " ".join(args), flush=True)
    return subprocess.run(args, cwd=cwd, check=True, timeout=timeout, **kwargs)
write()
try:
    with tempfile.TemporaryDirectory(prefix="yorp-qualification-") as tmp:
        src = pathlib.Path(tmp) / "src"
        run(["git", "-c", "core.hooksPath=/dev/null", "init", str(src)], tmp)
        run(["git", "remote", "add", "origin", "https://github.com/" + item["repository"] + ".git"], src)
        run(["git", "fetch", "--depth=1", "--no-tags", "origin", item["sha"]], src)
        run(["git", "-c", "core.hooksPath=/dev/null", "checkout", "--detach", "FETCH_HEAD"], src)
        if subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=src, text=True).strip() != item["sha"]:
            raise RuntimeError("Source revision mismatch")
        evidence = dest / "license-evidence"
        evidence.mkdir(exist_ok=True)
        for f in src.iterdir():
            if f.is_file() and f.name.upper().startswith(("LICENSE", "COPYING", "NOTICE", "COMMERCIAL-LICENSE")):
                shutil.copy2(f, evidence / f.name)
        if not any(evidence.iterdir()):
            raise RuntimeError("License evidence missing")
        for lock in ["package.json", "package-lock.json", "bun.lock"]:
            if (src / lock).is_file():
                shutil.copy2(src / lock, evidence / lock)
        env = {**os.environ, "CI": "true", "HUSKY": "0"}
        if name == "24picture":
            output = src / "public"
            # Static candidate only: never publish PHP endpoints or execute them.
            # Keep original application and license for internal testing.
            report["dependencyAudit"] = "vendored libraries require manual license and vulnerability inventory"
        elif name == "vert":
            env.update({"PUB_HOSTNAME": "localhost:8765", "PUB_PLAUSIBLE_URL": "",
                        "PUB_ENV": "development", "PUB_VERTD_URL": "https://disabled.invalid",
                        "PUB_DISABLE_ALL_EXTERNAL_REQUESTS": "true", "PUB_DISABLE_FAILURE_BLOCKS": "true",
                        "PUB_DONATION_URL": "https://disabled.invalid", "PUB_STRIPE_KEY": ""})
            run(["npm", "exec", "--yes", "--package=bun@1.3.5", "--", "bun", "install", "--frozen-lockfile"], src, env=env)
            run(["npm", "exec", "--yes", "--package=bun@1.3.5", "--", "bun", "run", "build"], src, env=env)
            output = src / "build"
            report["dependencyAudit"] = "Bun lock retained; separate advisory and license review pending"
        else:
            run(["npm", "ci", "--no-audit", "--no-fund"], src, env=env)
            audit = subprocess.run(["npm", "audit", "--json", "--omit=dev"], cwd=src, text=True, capture_output=True, timeout=180)
            (evidence / "npm-audit.json").write_text(audit.stdout)
            report["dependencyAudit"] = {"exitCode": audit.returncode, "status": "evidence only; review required"}
            if name == "bentopdf":
                env.update({"SIMPLE_MODE": "true", "VITE_BRAND_NAME": "YorpHives PDF Lab",
                            "VITE_FOOTER_TEXT": "YorpHives evaluation • Based on BentoPDF",
                            "SITE_URL": "https://preview.invalid", "ALLOW_INDEXING": "false"})
            if name == "bentopdf" and os.environ.get("CF_PAGES_BRANCH") == "review-bentopdf":
                # English review only: skip the costly multilingual SEO/static generation.
                run(["npm", "run", "predev"], src, env=env)
                run(["npm", "exec", "--", "tsc"], src, env=env)
                run(["npm", "run", "build:docker"], src, env=env)
            else:
                run(["npm", "run", "build"], src, env=env)
            output = src / ("dist" if name == "bentopdf" else "build")
        if not (output / "index.html").is_file():
            raise RuntimeError("Build produced no index.html: " + str(output))
        shutil.copytree(output, dest / "site", ignore=shutil.ignore_patterns("*.php", ".git", "api") if name == "24picture" else None)
        shutil.copy2(evidence / "LICENSE", dest / "site" / "UPSTREAM-LICENSE.txt")
        files = [f for f in (dest / "site").rglob("*") if f.is_file()]
        report.update({"build": "passed", "files": len(files), "bytes": sum(f.stat().st_size for f in files),
                       "assetsOver25MiB": [str(f.relative_to(dest / "site")) for f in files if f.stat().st_size > 25 * 1024 * 1024]})
        print("BUILD PASSED:", name, report["files"], "files", flush=True)
except Exception as error:
    report.update({"build": "failed", "error": str(error)})
    raise
finally:
    write()
