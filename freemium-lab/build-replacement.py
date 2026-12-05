"""Build isolated, pinned upstream applications for review. Never publish production."""
import hashlib, html, json, os, pathlib, re, shutil, subprocess, sys, tempfile
root=pathlib.Path(__file__).resolve().parent
name=sys.argv[1]
if os.environ.get("CF_PAGES_BRANCH")!="review-extra-"+name: raise SystemExit("Preview branch required")
sources={x["id"]:x for x in json.loads((root/"replacement-upstreams.json").read_text())}
item=sources[name]
site=root/"hosted-preview"
if site.exists(): shutil.rmtree(site)
site.mkdir()
env={**os.environ,"CI":"true","HUSKY":"0"}
def run(args,cwd):
    subprocess.run(args,cwd=cwd,env=env,check=True,timeout=600)
def checkout(key,folder):
    i=sources[key]
    run(["git","init","--quiet",str(folder)],folder.parent)
    run(["git","fetch","--depth=1","--no-tags","https://github.com/"+i["repository"]+".git",i["sha"]],folder)
    run(["git","-c","core.hooksPath=/dev/null","checkout","--quiet","--detach","FETCH_HEAD"],folder)
    assert subprocess.check_output(["git","rev-parse","HEAD"],cwd=folder,text=True).strip()==i["sha"]
def copy(src,dst):
    if src.is_symlink(): raise RuntimeError("Unexpected symlink "+str(src))
    if src.is_dir():
        dst.mkdir(parents=True,exist_ok=True)
        for f in src.iterdir():
            if f.name not in {".git","node_modules","tests","test"}: copy(f,dst/f.name)
    else:
        dst.parent.mkdir(parents=True,exist_ok=True)
        shutil.copy2(src,dst)
with tempfile.TemporaryDirectory() as t:
    src=pathlib.Path(t)/name
    checkout(name,src)
    if name in {"omnitools","certificate","renamer","doc-scanner"}:
        run(["npm","ci","--no-audit","--no-fund"],src)
        if name=="renamer":
            run(["npm","exec","--","tsc","-b"],src)
            run(["npm","exec","--","vite","build","--base","/"],src)
        else: run(["npm","run","demo:build" if name=="doc-scanner" else "build"],src)
        copy(src/("demo-dist" if name=="doc-scanner" else "dist"),site)
    elif name in {"it-tools","cloakimg"}:
        version="9.11.0" if name=="it-tools" else "12.25.1"
        # Use the upstream package manager and lockfile, no global installation.
        cmd=["npm","exec","--yes","--package=pnpm@"+version,"--","pnpm"]
        run(cmd+["install","--frozen-lockfile"],src)
        run(cmd+["run","build"],src)
        copy(src/"dist",site)
    elif name=="invoice":
        for p in ["index.html","favicon.svg","src"]:copy(src/p,site/p)
        office=pathlib.Path(t)/"office"
        checkout("office",office)
        vendor=office/"tools/doc-generator/vendor"
        copy(vendor,site/"vendor")
        text=(site/"index.html").read_text().replace("https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js","/vendor/pdf-lib.min.js")
        (site/"index.html").write_text(text)
    elif name=="czqr":
        copy(src/"docs",site)
    elif name=="checksum":
        for p in ["index.html","icons","manifest.json"]:copy(src/p,site/p)
        p=site/"index.html";p.write_text(p.read_text().replace("if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});",""))
    elif name=="data-cleaner":
        copy(src/"index.html",site/"index.html")
        if (src/"assets").exists():copy(src/"assets",site/"assets")
    elif name=="unzipify":
        for p in ["index.html","style.css","script.js","jszip.js","heic2any.js","assets","OpenSource.md"]:
            copy(src/p,site/p)
        p=site/"index.html"
        s=p.read_text()
        s=re.sub(r'<script>// Adding separated JS files[\s\S]*?</script>','<script src="./script.js"></script>',s)
        p.write_text(s)
    elif name=="csv-cleaner":
        # This upstream needs Tailwind CDN runtime; retain original source, no unsupported substitution.
        raise SystemExit("Requires vendored Tailwind runtime; use existing CSV workspace instead")
    else: raise SystemExit("No standalone preview for "+name)
    copy(src/"LICENSE",site/"UPSTREAM-LICENSE.txt")
    if not (site/"index.html").is_file():raise RuntimeError("Missing entry page")
    # Preserve exact upstream source and license links. Preview-only origin with blocked external network.
    footer='<aside style="position:fixed;bottom:0;right:0;z-index:2147483647;background:#fff;color:#111;padding:6px;font:12px system-ui"><a href="/review.html">Preview · source &amp; license</a></aside>'
    index=site/"index.html";s=index.read_text()
    if "</body>" in s.lower():index.write_text(re.sub(r"</body>",footer+"</body>",s,count=1,flags=re.I))
    else:index.write_text(s+footer)
    source="https://github.com/"+item["repository"]+"/tree/"+item["sha"]
    (site/"review.html").write_text('<!doctype html><html lang="en"><meta charset="utf-8"><title>Source and license</title><h1>'+html.escape(name)+'</h1><p>Preview only. Use synthetic files.</p><p><a href="/">Open tool</a> · <a href="/UPSTREAM-LICENSE.txt">License</a> · <a href="'+source+'">Pinned upstream source</a> · <a href="https://github.com/solopreneursid/YorpHives_Website/tree/review-extra-'+name+'/freemium-lab">Build adaptation</a></p><p><a href="https://preview-borrowed-tool-integr.yorphives-v1-review.pages.dev/freemium-preview/replacements.html">Return to YorpHives tools</a></p>')
    # Inline scripts required by several unmodified static apps; only on isolated review origins.
    inline=" 'unsafe-inline'" if name in {"invoice","czqr","checksum","data-cleaner","unzipify"} else ""
    (site/"_headers").write_text("/*\n  X-Robots-Tag: noindex, nofollow\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  X-Frame-Options: DENY\n  Cross-Origin-Opener-Policy: same-origin\n  Cross-Origin-Embedder-Policy: credentialless\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'"+inline+"; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' blob: data:; worker-src 'self' blob:; media-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'\n")
    (site/"robots.txt").write_text("User-agent: *\nDisallow: /\n")
    (site/"replacement-source.json").write_text(json.dumps({"app":name,"source":item,"productionApproved":False}))
    large=[str(p.relative_to(site)) for p in site.rglob("*") if p.is_file() and p.stat().st_size>25*1024*1024]
    if large:
        from engine_assets import prepare_engines
        prepare_engines(site,{"assetsOver25MiB":large,"upstream":{"id":name}},os.environ.get("CF_PAGES_COMMIT_SHA",""))
    print("REPLACEMENT PREVIEW BUILD READY",name,flush=True)
