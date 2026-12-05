"""Preview presentation adapter. Preserve processor bundles, source and license evidence."""
import hashlib, html, json, pathlib, re, shutil, sys
root=pathlib.Path(__file__).resolve().parent
site=pathlib.Path(sys.argv[1]).resolve()
app=sys.argv[2]
names={"bentopdf":"PDF Studio","squoosh":"Advanced Image Compressor","vert":"File Converter","toolkit":"Data & Text Studio","invoice":"Invoice & Quotation Maker","czqr":"QR & Barcode Studio","checksum":"Checksum Tool","data-cleaner":"Data Cleaner","unzipify":"Archive Manager","certificate":"Certificate Maker","renamer":"Batch File Renamer","omnitools":"Utility Studio","it-tools":"Developer Studio","doc-scanner":"Document Scanner","cloakimg":"Image Editor"}
assert app in names and site.is_dir()
name=names[app]
shared=site/"yh-ui"
shared.mkdir(exist_ok=True)
for file in ["tool-shell.css","tool-shell.js","brand-icon.webp"]:shutil.copy2(root/"ui"/file,shared/file)
hub="https://preview-borrowed-tool-integr.yorphives-v1-review.pages.dev/tools/"
# Keep the upstream notice pages untouched; expose notices in the common header.
def title_for(p):
    rel=p.relative_to(site).as_posix()
    if app=="toolkit":
        labels={"file-converter":"Data Converter","text-toolkit":"Text Editor Toolkit","sheet-cleaner":"Data Cleaner","qr-barcode-maker":"QR & Barcode Toolkit","doc-generator":"Document Generator","pdf-toolkit":"PDF Toolkit","image-tools":"Image Tools","neonsig":"File Inspector"}
        return next((v for k,v in labels.items() if k in p.parts),name)
    if app=="bentopdf" and p.stem not in ("index","404"):
        return p.stem.replace("-"," ").title().replace("Pdf","PDF").replace("Ocr","OCR").replace("Jpg","JPG").replace("Png","PNG")
    if app=="czqr" and p.stem=="reader":return "QR Code Scanner"
    return name
def protect_hashes():
    return {str(p.relative_to(site)):hashlib.file_digest(p.open("rb"),"sha256").hexdigest() for p in site.rglob("*") if p.is_file() and p.suffix.lower()!=".html" and not p.is_relative_to(shared)}
before=protect_hashes()
count=0
for p in sorted(site.rglob("*.html")):
    rel=p.relative_to(site).as_posix()
    if rel=="review.html" or rel.startswith(("license-evidence/","notices/","__engine_parts/","yh-ui/")):continue
    s=p.read_text(encoding="utf-8")
    if not re.search(r"</head>",s,re.I) or not re.search(r"<body\b",s,re.I):continue
    original_scripts=re.findall(r"<script\b[^>]*>[\s\S]*?</script>",s,flags=re.I)
    label=title_for(p)
    notice="/review.html"
    if app=="toolkit":notice="/notices/neonsig.txt" if "neonsig" in p.parts else "/notices/office.txt"
    # Only head metadata is rewritten here. Never replace strings across executable bundles.
    s=re.sub(r"<title\b[^>]*>[\s\S]*?</title>",lambda _: "<title>"+html.escape(label)+" | YorpHives</title>",s,count=1,flags=re.I)
    s=re.sub(r'<link\b(?=[^>]*\brel=["\'](?:shortcut icon|icon|apple-touch-icon)["\'])[^>]*>',"",s,flags=re.I)
    # Static presentation names; use exact markup on known upstream templates.
    if app=="invoice":
        s=s.replace("<h1>Invoice <span>PDF</span> Solo</h1>","<h1>Invoice &amp; Quotation Maker</h1>")
    if app=="czqr":
        s=re.sub(r'<a\b[^>]*href=["\']https://www\.paypal\.com/paypalme/[^"\']+["\'][^>]*>[\s\S]*?</a>',"",s,flags=re.I)
        s=s.replace("CZQR — QR GENERATOR &amp; READER","QR &amp; BARCODE STUDIO")
        # Replace visible copy only. Preserve the QR engine and original scripts.
        s=s.replace("czQR — QR Generator & Reader","QR &amp; Barcode Studio").replace("czQR Scanner","QR Code Scanner")
        s=re.sub(r'(?i)(<textarea\b[^>]*>)https://github\.com/cyberzilla/czQR(</textarea>)',r'\g<1>https://example.com\g<2>',s)
        s=re.sub(r'(<footer class="footer">)[\s\S]*?(</footer>)',r'\g<1>Browser-based code tools · <a href="/review.html">Source, credits &amp; licenses</a>\g<2>',s,count=1)
    # For hydrated applications, add shell as an independent sibling after startup.
    assets='<link rel="icon" href="/yh-ui/brand-icon.webp" type="image/webp"><link rel="stylesheet" href="/yh-ui/tool-shell.css"><meta name="yh-tool-app" content="'+html.escape(app)+'"><meta name="yh-tool-name" content="'+html.escape(label)+'"><meta name="yh-tool-notice" content="'+html.escape(notice)+'"><meta name="yh-tool-hub" content="'+hub+'"><script defer src="/yh-ui/tool-shell.js"></script>'
    s=re.sub(r"</head>",lambda _:assets+"</head>",s,count=1,flags=re.I)
    adapter_script='<script defer src="/yh-ui/tool-shell.js"></script>'
    current_scripts=re.findall(r"<script\b[^>]*>[\s\S]*?</script>",s,flags=re.I)
    assert current_scripts.count(adapter_script)==1
    assert [x for x in current_scripts if x!=adapter_script]==original_scripts,rel
    p.write_text(s,encoding="utf-8")
    count+=1
assert count>0
assert protect_hashes()==before,"Processing engine changed"
(site/"yh-ui"/"identity.json").write_text(json.dumps({"schema":2,"app":app,"name":name,"pages":count,"processingAssetsPreserved":True,"nonHtmlFilesPreserved":True,"previewOnly":True},indent=2))
print("BRAND ADAPTER READY",app,count,flush=True)
