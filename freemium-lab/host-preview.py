"""Build a separate, noindex, credential-free review origin for a pinned app."""
import html, json, os, pathlib, shutil, subprocess, sys
root = pathlib.Path(__file__).resolve().parent
names = {"review-bentopdf": "bentopdf", "review-squoosh": "squoosh", "review-vert": "vert"}
branch = os.environ.get("CF_PAGES_BRANCH", "")
if branch.startswith("review-extra-"):
    subprocess.run([sys.executable, str(root / "build-replacement.py"), branch.removeprefix("review-extra-")], check=True)
    raise SystemExit(0)
if branch == "review-toolkit":
    subprocess.run([sys.executable, str(root / "copy-replacements.py")], check=True)
    raise SystemExit(0)
if branch not in names:
    raise SystemExit("Only explicitly selected upstream review branches can be built")
name = names[branch]
subprocess.run([sys.executable, str(root / "qualify.py"), name], check=True)
q = root / "qualification" / name
report = json.loads((q / "report.json").read_text())
if report["build"] != "passed" or report["assetsOver25MiB"]:
    raise SystemExit("Cloudflare static asset limit or build failure: " + json.dumps(report))
site = root / "hosted-preview"
if site.exists():
    shutil.rmtree(site)
shutil.copytree(q / "site", site)
shutil.copytree(q / "license-evidence", site / "license-evidence")
item = report["upstream"]
source = "https://github.com/" + item["repository"] + "/tree/" + item["sha"]
config = "https://github.com/solopreneursid/YorpHives_Website/tree/" + branch + "/freemium-lab"
archive = "https://github.com/" + item["repository"] + "/archive/" + item["sha"] + ".tar.gz"
# Keep original application output and license. Add corresponding source and build instructions.
page = """<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Upstream application review</title></head><body><main><h1>YorpHives upstream application review</h1><p>Original application: {name}. License: {license}. Evaluation only; use synthetic or non-sensitive files. No paid plan or production readiness claim.</p><p><a href="/">Open original application</a> · <a href="UPSTREAM-LICENSE.txt">License</a> · <a href="{source}">Exact upstream source</a> · <a href="{archive}">Source archive</a> · <a href="{config}">Build configuration and modifications</a></p><p><a href="license-evidence/LICENSE">Original license notice</a>. Bundled components may have separate licenses.</p><p><a href="https://preview-borrowed-tool-integr.yorphives-v1-review.pages.dev/#tools">Return to YorpHives Free Tools preview</a></p></main></body></html>"""
(site / "review.html").write_text(page.format(name=html.escape(name), license=html.escape(item["license"]),source=html.escape(source),archive=html.escape(archive),config=html.escape(config)),encoding="utf-8")
# Separate origin, no bindings, no indexing. Block network requests to other origins.
# Do not silently enable remote conversion or fetch user data.
(site / "_headers").write_text("""/*
  X-Robots-Tag: noindex, nofollow
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  X-Frame-Options: DENY
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: credentialless
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' blob: data:; worker-src 'self' blob:; media-src 'self' blob: data:; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'
""",encoding="utf-8")
(site / "robots.txt").write_text("User-agent: *\nDisallow: /\n",encoding="utf-8")
(site / "_routes.json").write_text('{"version":1,"include":["/*"],"exclude":["/*"]}\n',encoding="utf-8")
# Visible source/review link on entry page without altering application engines.
index = site / "index.html"
text = index.read_text(encoding="utf-8")
if "</body>" not in text.lower():
    raise SystemExit("No entry-page body closing tag")
import re
text = re.sub(r"</body>", '<aside style="position:fixed;bottom:0;right:0;z-index:2147483647;background:white;color:black;padding:8px;font:12px system-ui"><a href="/review.html">Review · source &amp; license</a></aside></body>',text,count=1,flags=re.I)
index.write_text(text,encoding="utf-8")
print("ISOLATED REVIEW BUILD READY",name,flush=True)
