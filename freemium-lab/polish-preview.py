"""Update presentation of previously verified branded artifacts, without recompiling engines."""
import hashlib,html,json,pathlib,re,shutil,sys
root=pathlib.Path(__file__).resolve().parent
site=pathlib.Path(sys.argv[1]).resolve()
app=sys.argv[2]
ui=site/"yh-ui"
identity=json.loads((ui/"identity.json").read_text())
assert identity["app"]==app and identity["previewOnly"] is True
assert identity["processingAssetsPreserved"] is True
def digest():
    result={}
    for p in site.rglob("*"):
        if p.is_file() and not p.is_relative_to(ui):
            if p.suffix.lower()==".html":
                result[str(p.relative_to(site))]=re.findall(r"<script\b[^>]*>[\s\S]*?</script>",p.read_text(),flags=re.I)
            else:
                with p.open("rb") as f:result[str(p.relative_to(site))]=hashlib.file_digest(f,"sha256").hexdigest()
    return result
before=digest()
for name in ("tool-shell.js","tool-shell.css"):shutil.copy2(root/"ui"/name,ui/name)
notices={"/review.html"}
if app=="toolkit":notices={"/notices/office.txt","/notices/neonsig.txt"}
for n in notices:assert (site/n.lstrip("/")).is_file(),n
# Preserve original review files, source links and license texts; a neutral legal landing
# page consolidates navigation without removing attribution from the distribution.
credits={"bentopdf":"Based on BentoPDF, version 2.8.12 (AGPL-3.0).","vert":"© 2026 VERT. Original source revision 5f014fb (AGPL-3.0).","invoice":"Original application by Amir Hussain / AamirTechs.","unzipify":"Original application: Unzipify by dinoosauro.","toolkit":"Offline Office Toolkit and NeonSig. See each original license.","czqr":"Original application: czQR by cyberzilla."}
links="".join('<li><a href="'+html.escape(n)+'">'+("Original source, copyright and license information" if n=="/review.html" else html.escape(n.rsplit("/",1)[-1]))+'</a></li>' for n in sorted(notices))
if app=="toolkit":
    links+='<li><a href="https://github.com/stevensalve/offline-office-toolkit/tree/d232101f95dec670d74dd58ea702272005a2640a">Office Toolkit source</a></li><li><a href="https://github.com/atahan99/NeonSig/tree/6d5410c0d6fa324248dca8472540a2e78112f0b2">File inspector source</a></li>'
if app=="vert":links+='<li><a href="/privacy">Privacy information</a></li><li><a href="https://github.com/VERT-sh/VERT">Original project source</a></li><li><a href="https://discord.gg/kqevGxYPak">Original project community</a></li>'
(ui/"legal.html").write_text('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Legal &amp; credits | YorpHives</title><link rel="stylesheet" href="/yh-ui/legal.css"></head><body><main><a href="https://preview-borrowed-tool-integr.yorphives-v1-review.pages.dev/tools/">← Free Tools</a><h1>Legal &amp; credits</h1><p>Preview distribution. Original software retains its respective copyright and license terms.</p><p>'+html.escape(credits.get(app,identity["name"]))+'</p><ul>'+links+'</ul></main></body></html>')
(ui/"legal.css").write_text('body{background:#f5f4ed;color:#17241d;font:16px/1.6 system-ui,sans-serif;margin:0}main{max-width:740px;margin:36px auto;padding:24px;background:#fffefa;border:1px solid #cad8c3;border-radius:16px}a{color:#285d37}li{margin:12px 0}')
count=0
for p in site.rglob("*.html"):
    if p.is_relative_to(ui):continue
    s=p.read_text()
    if 'name="yh-tool-app"' not in s:continue
    if 'name="yh-tool-legal"' not in s:
        s=re.sub(r"</head>",'<meta name="yh-tool-legal" content="/yh-ui/legal.html"></head>',s,count=1,flags=re.I)
        p.write_text(s)
    count+=1
assert count>0
assert digest()==before,"Existing scripts or non-HTML assets changed"
identity.update(schema=3,uiRevision="audit-remediation-3",legalPage="/yh-ui/legal.html",presentationOnly=True,htmlScriptsPreserved=True)
(ui/"identity.json").write_text(json.dumps(identity,indent=2))
print("UI POLISH READY",app,count,"pages; existing scripts and non-HTML assets verified",flush=True)
