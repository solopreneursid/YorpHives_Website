"""One-shot Office conversion reference. No HTTP listener or persistent storage."""
import json, pathlib, subprocess, sys, tempfile, zipfile, stat
from xml.etree import ElementTree as ET
from pathlib import PurePosixPath

FILTERS={'.docx':('word/document.xml','writer_pdf_Export'),'.xlsx':('xl/workbook.xml','calc_pdf_Export'),'.pptx':('ppt/presentation.xml','impress_pdf_Export')}
MAX_INPUT=8*1024*1024
MAX_EXPANDED=64*1024*1024

def inspect(path):
    if path.suffix.lower() not in FILTERS or not path.is_file() or path.stat().st_size>MAX_INPUT:
        raise ValueError('Unsupported Office format or file size')
    required,export=FILTERS[path.suffix.lower()]
    with zipfile.ZipFile(path) as archive:
        entries=archive.infolist()
        if not 1<=len(entries)<=1200:raise ValueError('Too many ZIP entries')
        names=set();expanded=0
        for i in entries:
            n=i.filename;p=PurePosixPath(n)
            if not n or p.is_absolute() or '\\' in n or '..' in p.parts or ':' in n or n in names or stat.S_ISLNK(i.external_attr>>16):
                raise ValueError('Unsafe Office archive entry')
            names.add(n);expanded+=i.file_size
            if expanded>MAX_EXPANDED or i.file_size>16*1024*1024 or i.flag_bits&1:
                raise ValueError('Archive expansion limit or encrypted entry')
            lower=n.lower()
            if any(x in lower for x in ('vbaproject','activex','/embeddings/','/externallinks/')):
                raise ValueError('Macros, embedded objects and external workbook links are unsupported')
            if n.endswith('.rels') or n.endswith('.xml'):
                raw=archive.read(i)
                if b'<!DOCTYPE' in raw.upper() or b'<!ENTITY' in raw.upper():raise ValueError('XML entities are unsupported')
                if n.endswith('.rels'):
                    root=ET.fromstring(raw)
                    if any(e.attrib.get('TargetMode','').lower()=='external' for e in root.iter()):
                        raise ValueError('External relationships are unsupported')
        if required not in names or '[Content_Types].xml' not in names:
            raise ValueError('Wrong Office document structure')
    return export

def run(args,timeout):
    return subprocess.run(args,check=True,capture_output=True,text=True,timeout=timeout).stdout

def main():
    src=pathlib.Path(sys.argv[1]);dest=pathlib.Path('/output/result.pdf')
    if dest.exists():raise ValueError('Output directory must be empty')
    export=inspect(src)
    with tempfile.TemporaryDirectory(prefix='yh-office-',dir='/tmp') as temp:
        root=pathlib.Path(temp)
        profile=root/'profile'
        run(['soffice','-env:UserInstallation='+profile.as_uri(),'--headless','--nologo','--nodefault','--nofirststartwizard','--convert-to','pdf:'+export,'--outdir',str(root),str(src)],75)
        pdf=root/(src.stem+'.pdf')
        if not pdf.is_file() or not 5<=pdf.stat().st_size<=25*1024*1024 or pdf.open('rb').read(5)!=b'%PDF-':raise ValueError('Invalid output')
        info=run(['pdfinfo',str(pdf)],15)
        pages=int(next(line.split(':',1)[1] for line in info.splitlines() if line.startswith('Pages:')))
        if not 1<=pages<=100:raise ValueError('Page budget exceeded')
        dest.write_bytes(pdf.read_bytes())
        print(json.dumps({'pages':pages,'bytes':dest.stat().st_size,'engine':run(['soffice','--version'],10).strip()}))
if __name__=='__main__':
    try:main()
    except (ValueError,zipfile.BadZipFile,ET.ParseError,subprocess.SubprocessError,OSError) as e:
        print('Office conversion rejected: '+type(e).__name__,file=sys.stderr);sys.exit(1)
