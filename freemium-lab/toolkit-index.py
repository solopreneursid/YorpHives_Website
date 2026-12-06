"""Adapt only the static toolkit index; preserve every processing asset and legal notice."""
import hashlib, html, json, pathlib, re, sys
site=pathlib.Path(sys.argv[1]).resolve()
assert sys.argv[2]=="toolkit"
ui=site/"yh-ui"
identity_path=ui/"identity.json"
identity=json.loads(identity_path.read_text())
assert identity["app"]=="toolkit" and identity["schema"]==3 and identity["previewOnly"] is True
assert identity["processingAssetsPreserved"] is True
index=site/"index.html"
old=index.read_text()
assert not re.search(r"<script\b",old,re.I),"Existing index scripts must be preserved"
assert "name=\"yh-tool-app\"" not in old,"Expected unadapted index"
for p in ["yh-ui/tool-shell.js","yh-ui/tool-shell.css","yh-ui/legal.html","yh-ui/brand-icon.webp","notices/office.txt","notices/neonsig.txt"]:
    assert (site/p).is_file(),p
style=ui/"toolkit-index.css"
def snapshot():
    result={}
    for p in site.rglob("*"):
        if p.is_file() and p not in (index,identity_path,style):
            with p.open("rb") as f:result[p.relative_to(site).as_posix()]=hashlib.file_digest(f,"sha256").hexdigest()
    return result
before=snapshot()
entries=[
    ("Text Editor Toolkit","Count, compare and transform text.","/tools/text-toolkit/"),
    ("Data Converter","Convert between CSV, Excel and JSON.","/tools/file-converter/"),
    ("Data Cleaner","Clean and extract spreadsheet data.","/tools/sheet-cleaner/"),
    ("QR & Barcode Toolkit","Generate machine-readable codes.","/tools/qr-barcode-maker/"),
    ("Document Generator","Create business documents.","/tools/doc-generator/"),
    ("PDF Toolkit","Work with PDF documents.","/tools/pdf-toolkit/"),
    ("Image Tools","Prepare and convert images.","/tools/image-tools/"),
    ("File Inspector","Identify file formats.","/neonsig/"),
]
manifest=json.loads((site/"replacement-source.json").read_text())
assert {r[1] for r in manifest["workspaces"]}=={r[2] for r in entries}
assert all((site/path.strip("/")/"index.html").is_file() for _,_,path in entries)
cards="".join('<a class="yh-index-card" href="'+html.escape(path)+'"><h2>'+html.escape(title)+'</h2><p>'+html.escape(desc)+'</p><span aria-hidden="true">↗</span></a>' for title,desc,path in entries)
index.write_text("""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="yh-tool-app" content="toolkit"><meta name="yh-tool-name" content="Data &amp; Text Studio"><meta name="yh-tool-notice" content="/notices/office.txt"><meta name="yh-tool-legal" content="/yh-ui/legal.html"><meta name="yh-tool-hub" content="https://preview-borrowed-tool-integr.yorphives-v1-review.pages.dev/tools/"><title>Data &amp; Text Studio | YorpHives</title><link rel="icon" href="/yh-ui/brand-icon.webp"><link rel="stylesheet" href="/yh-ui/tool-shell.css"><link rel="stylesheet" href="/yh-ui/toolkit-index.css"><script defer src="/yh-ui/tool-shell.js"></script></head><body><main class="yh-index"><h1>Data &amp; Text Studio</h1><p>Choose a workspace to get started.</p><section class="yh-index-grid" aria-label="Available workspaces">"""+cards+"""</section><p class="yh-index-note">Preview only. Use non-sensitive test data.</p><noscript><p><a href="/yh-ui/legal.html">Legal &amp; credits</a> · <a href="https://preview-borrowed-tool-integr.yorphives-v1-review.pages.dev/tools/">Free Tools</a></p></noscript></main></body></html>""",encoding="utf-8")
style.write_text("""*{box-sizing:border-box}body{margin:0;background:#f5f4ed;color:#17241d;font:16px/1.6 system-ui,sans-serif}.yh-index{width:min(1120px,calc(100% - 32px));margin:32px auto}.yh-index h1{font-size:clamp(28px,5vw,44px);line-height:1.15;letter-spacing:-.045em;margin:0 0 8px}.yh-index p{color:#46564b;margin:0 0 20px}.yh-index-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:12px}.yh-index-card{display:block;position:relative;min-width:0;padding:20px 42px 20px 20px;border:1px solid #cad8c3;border-radius:14px;background:#fffefa;color:#17241d;text-decoration:none;box-shadow:0 4px 0 -2px #c1d1bc}.yh-index-card h2{font-size:17px;margin:0 0 6px}.yh-index-card p{font-size:14px;margin:0}.yh-index-card span{position:absolute;right:16px;top:20px;color:#327b4f}.yh-index-card:hover{border-color:#327b4f}.yh-index-card:focus-visible{outline:3px solid #327b4f;outline-offset:3px}.yh-index .yh-index-note{font-size:13px;margin-top:22px}""",encoding="utf-8")
assert snapshot()==before,"Unexpected change outside toolkit landing presentation"
identity.update(uiRevision="toolkit-index-1",landingPageAdapted=True)
identity_path.write_text(json.dumps(identity,indent=2),encoding="utf-8")
print("TOOLKIT LANDING READY: 8 workspaces; all pre-existing non-index files preserved")
