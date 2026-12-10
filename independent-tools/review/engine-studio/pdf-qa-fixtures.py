"""Realistic PDFs produced by independent PDF writers (test dependencies only)."""
import math, os, shutil, sys
from pathlib import Path
from PIL import Image
from reportlab import rl_config
from reportlab.pdfgen import canvas
import fitz

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
rl_config.useA85 = 0

for tone in ("blue", "red"):
    w, h = 2200, 1550
    buf = bytearray(w*h*3)
    rand = 2077
    for y in range(h):
        for x in range(w):
            rand=(1664525*rand+1013904223)&0xffffffff
            grain=((rand>>28)-8)*2
            wave=round(17*math.sin(x/117)*math.sin(y/156))
            bands = (x // 125 + y // 100) % 2 * 18
            drift = grain + wave + bands
            rgb = (53,125,202) if tone=="blue" else (204,91,52)
            p=(y*w+x)*3
            buf[p:p+3]=bytes(max(0,min(255,v+drift)) for v in rgb)
    Image.frombytes("RGB",(w,h),bytes(buf)).save(out/(tone+".jpg"),quality=98,subsampling=0)

mixed=out/"mixed-classic.pdf"
c=canvas.Canvas(str(mixed),pagesize=(500,680),pageCompression=0,invariant=True)
c.setTitle("First-party compression QA")
for i,tone in enumerate(["blue","red"],1):
    c.bookmarkPage("page"+str(i))
    c.addOutlineEntry("Section "+str(i),"page"+str(i))
    c.setFont("Helvetica",16)
    c.drawString(45,622,"SELECTABLE TEXT - PAGE "+str(i))
    c.setLineWidth(1)
    c.drawImage(str(out/(tone+".jpg")),45,228,width=410,height=275)
    c.setStrokeColorRGB(.03,.25,.12)
    c.rect(43,226,414,279,stroke=1,fill=0)
    c.linkURL("https://example.org/test-link", (44,617,333,644))
    for j in range(380):
        c.line(49+j/10,180,72+j/10,181)
    c.showPage()
c.save()
with fitz.open(mixed) as src:
    src.save(out/"mixed-streams.pdf",use_objstms=1,deflate=True,garbage=3)
    src.save(out/"encrypted.pdf",encryption=fitz.PDF_ENCRYPT_AES_256,owner_pw="TestOwnerPDF",user_pw="TestPassPDF")
with fitz.open() as doc:
    page=doc.new_page()
    page.insert_text((40,42),"ALREADY COMPACT TEXT")
    doc.save(out/"compact.pdf",deflate=True,use_objstms=1)
shutil.copyfile(mixed,out/"incremental.pdf")
with fitz.open(out/"incremental.pdf") as doc:
    doc.set_metadata({"title":"Edited metadata"})
    doc.saveIncr()
with fitz.open(mixed) as doc:
    # A real signature-field structure, unsigned. It must still not be touched by this preview.
    page=doc[0]
    widget=fitz.Widget()
    widget.field_name="Signature"
    widget.field_type=fitz.PDF_WIDGET_TYPE_SIGNATURE
    widget.rect=fitz.Rect(55,525,238,566)
    page.add_widget(widget)
    doc.save(out/"signable.pdf")
