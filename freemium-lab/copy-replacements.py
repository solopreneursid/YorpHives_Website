"""Copy explicitly selected static workspaces, without executing upstream code."""
import hashlib, html, json, os, pathlib, shutil, subprocess, tempfile
ROOT=pathlib.Path(__file__).resolve().parent
assert os.environ.get("CF_PAGES_BRANCH")=="review-toolkit", "Preview-only branch required"
site=ROOT/"hosted-preview"
if site.exists(): shutil.rmtree(site)
site.mkdir()
sources={x["id"]:x for x in json.loads((ROOT/"replacement-upstreams.json").read_text())}
office=["text-toolkit","file-converter","sheet-cleaner","qr-barcode-maker","doc-generator","pdf-toolkit","image-tools"]
entries=[]
def clone(item,dest):
    subprocess.run(["git","-c","core.hooksPath=/dev/null","init","--quiet",str(dest)],check=True)
    subprocess.run(["git","-C",str(dest),"fetch","--depth=1","--no-tags","https://github.com/"+item["repository"]+".git",item["sha"]],check=True,timeout=180)
    subprocess.run(["git","-C",str(dest),"-c","core.hooksPath=/dev/null","checkout","--quiet","--detach","FETCH_HEAD"],check=True)
    assert subprocess.check_output(["git","-C",str(dest),"rev-parse","HEAD"],text=True).strip()==item["sha"]
def safe_copy(src,dst):
    if src.is_symlink(): raise RuntimeError("Unexpected symlink "+str(src))
    if src.is_dir():
        dst.mkdir(parents=True,exist_ok=True)
        for p in src.iterdir():
            if p.name not in {"tests",".git","node_modules"}: safe_copy(p,dst/p.name)
    else:
        assert src.is_file() and src.stat().st_size<=25*1024*1024
        dst.parent.mkdir(parents=True,exist_ok=True)
        shutil.copy2(src,dst)
with tempfile.TemporaryDirectory() as temp:
    for key in ["office","neonsig"]:
        item=sources[key]
        src=pathlib.Path(temp)/key
        clone(item,src)
        safe_copy(src/"LICENSE",site/"notices"/(key+".txt"))
        if key=="office":
            for folder in office:
                source=src/"tools"/folder
                target=site/"tools"/folder
                for name in ["index.html","css","js","vendor","LICENSE"]:
                    if (source/name).exists(): safe_copy(source/name,target/name)
                entries.append((folder.replace("-"," ").title(),"/tools/"+folder+"/",key))
        else:
            for name in ["index.html","app.css","app.js","detect.js","favicon.svg","LICENSE"]:
                safe_copy(src/name,site/"neonsig"/name)
            entries.append(("File format inspector","/neonsig/",key))
        print("STATIC SOURCE COPIED",key,item["sha"],flush=True)
# Local navigation and source notices; original upstream workspaces are otherwise intact.
cards=[]
for title,url,key in entries:
    item=sources[key]
    cards.append(f'<article><a href="{url}"><h2>{html.escape(title)}</h2></a><p>Copied browser application · <a href="/notices/{key}.txt">MIT license</a> · <a href="https://github.com/{item["repository"]}/tree/{item["sha"]}">Pinned source</a></p></article>')
    p=site/url.strip("/")/"index.html"
    s=p.read_text()
    s=s.replace("</body>",'<footer><a href="/">All replacement tools</a> · <a href="/notices/'+key+'.txt">Upstream license</a></footer></body>')
    p.write_text(s)
(site/"index.html").write_text('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>YorpHives replacement tools preview</title><style>body{font:16px system-ui;margin:32px auto;max-width:960px;padding:0 20px;background:#f5f7f6;color:#163127}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:16px}article{padding:20px;background:white;border:1px solid #d1dcd4;border-radius:12px}a{color:#126448}h2{font-size:20px}</style><h1>YorpHives replacement tools</h1><p>Copied upstream applications. Evaluation only; use non-sensitive files.</p><p><a href="https://preview-borrowed-tool-integr.yorphives-v1-review.pages.dev/#tools">Return to Free Tools</a></p><main>'+''.join(cards)+'</main></html>')
(site/"_headers").write_text("/*\n  X-Robots-Tag: noindex, nofollow\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  X-Frame-Options: DENY\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'none'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'\n")
(site/"robots.txt").write_text("User-agent: *\nDisallow: /\n")
(site/"replacement-source.json").write_text(json.dumps({"source": [sources[k] for k in ["office","neonsig"]],"workspaces":entries,"productionApproved":False},indent=2))
print("STATIC REPLACEMENT BUILD READY",len(entries),"workspaces",flush=True)
