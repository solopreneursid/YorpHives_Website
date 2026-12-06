"""Native Office conversion reference, restricted to synthetic CI fixtures.
Not a network service, not a sandbox for untrusted documents."""
import pathlib
import subprocess
import tempfile
import sys
import json
def run(args):
    return subprocess.run(args, check=True, capture_output=True, text=True, timeout=90).stdout
def main():
    fixture_dir=pathlib.Path(sys.argv[1]).resolve()
    results=[]
    with tempfile.TemporaryDirectory(prefix="yh-office-reference-") as temp:
        root=pathlib.Path(temp)
        out=root/"output"; out.mkdir()
        for name,filter_name,expected in [
            ("fixture.docx","writer_pdf_Export","YORPHIVES OFFICE REFERENCE"),
            ("fixture.xlsx","calc_pdf_Export","YORPHIVES SPREADSHEET REFERENCE")]:
            src=fixture_dir/name
            if not src.is_file() or src.stat().st_size>2*1024*1024:
                raise RuntimeError("Missing synthetic fixture")
            run(["soffice","-env:UserInstallation="+(root/(name+"-profile")).as_uri(),"--headless","--nologo","--nodefault","--nofirststartwizard","--convert-to","pdf:"+filter_name,"--outdir",str(out),str(src)])
            pdf=out/(src.stem+".pdf")
            if not pdf.is_file() or not pdf.read_bytes().startswith(b"%PDF-"):
                raise RuntimeError("Office conversion did not produce PDF")
            extracted=run(["pdftotext",str(pdf),"-"])
            if expected not in " ".join(extracted.split()):
                raise RuntimeError("Expected content missing")
            results.append({"format":src.suffix,"pdfBytes":pdf.stat().st_size,"textVerified":True})
    print(json.dumps({"libreoffice":run(["soffice","--version"]).strip(),"results":results}))
if __name__=="__main__":main()
