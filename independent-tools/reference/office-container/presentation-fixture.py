"""Generate a synthetic presentation with native LibreOffice UNO-free command-line conversion."""
import pathlib,sys,subprocess,zipfile
root=pathlib.Path(sys.argv[1])
# Minimal ODP, generated entirely from original test content; LibreOffice exports to PPTX.
odp=root/'fixture.odp'
content="""<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" office:version="1.2"><office:body><office:presentation><draw:page draw:name="Reference"><draw:frame svg:x="1cm" svg:y="1cm" svg:width="20cm" svg:height="5cm"><draw:text-box><text:p>YORPHIVES SLIDE REFERENCE</text:p></draw:text-box></draw:frame></draw:page></office:presentation></office:body></office:document-content>"""
manifest="""<?xml version="1.0"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.presentation"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>"""
with zipfile.ZipFile(odp,'w') as z:
    z.writestr('mimetype','application/vnd.oasis.opendocument.presentation',compress_type=zipfile.ZIP_STORED)
    z.writestr('content.xml',content)
    z.writestr('META-INF/manifest.xml',manifest)
subprocess.run(['soffice','-env:UserInstallation='+(root/'fixture-profile').resolve().as_uri(),'--headless','--convert-to','pptx:Impress MS PowerPoint 2007 XML','--outdir',str(root),str(odp)],check=True,timeout=60)
if not (root/'fixture.pptx').is_file():raise RuntimeError('PPTX fixture generation failed')
