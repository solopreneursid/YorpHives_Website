"""Evaluate manually obtained competitor exports on the exact existing image corpus.
No network calls. Competitor samples must be obtained using permitted public interfaces.
Requires Python 3, Pillow and NumPy (as does compare-competitor.py).
"""
import argparse,hashlib,importlib.util,json,math,pathlib,statistics
from PIL import Image
spec=importlib.util.spec_from_file_location("metrics",pathlib.Path(__file__).with_name("compare-competitor.py"))
mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
def file(root,name):
    if not isinstance(name,str) or not name or pathlib.Path(name).name!=name:raise ValueError("Expected a simple filename")
    p=(root/name).resolve()
    if not p.is_relative_to(root) or not p.is_file() or not 0<p.stat().st_size<=20*1024*1024:raise ValueError("Missing or oversized file: "+name)
    return p
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def score(inp,out,fmt,floor):
    with Image.open(inp) as original,Image.open(out) as candidate:
        if original.width*original.height>4_000_000 or candidate.width*candidate.height>4_000_000 or original.size!=candidate.size or getattr(original,'n_frames',1)!=1 or getattr(candidate,'n_frames',1)!=1:
            raise ValueError("Nonmatching dimensions or unsupported image")
        if candidate.format!=fmt:raise ValueError("Unexpected output format: "+str(candidate.format))
        m=mod.metrics(original,candidate)
        return {"metrics":m,"qualified":m["ssim"]>=floor["ssim"] and m["psnr"]>=floor["psnr"] and m["alphaRmse"]<=floor["alphaRmse"],"bytes":out.stat().st_size,"sha256":sha(out)}
def main():
    p=argparse.ArgumentParser()
    p.add_argument("report",type=pathlib.Path);p.add_argument("corpus",type=pathlib.Path);p.add_argument("exports",type=pathlib.Path);p.add_argument("samples",type=pathlib.Path);p.add_argument("output",type=pathlib.Path)
    a=p.parse_args();corpus=a.corpus.resolve();exports=a.exports.resolve();Image.MAX_IMAGE_PIXELS=4_000_000
    report=json.loads(a.report.read_text());samples=json.loads(a.samples.read_text());floor=report["qualityFloor"]
    if floor!={"ssim":.96,"psnr":32,"alphaRmse":2}:raise ValueError("Unexpected quality floor")
    inventory={r["id"]:r for r in report["fixtureInventory"]};rows={(r["fixture"],r["format"]):r for r in report["rows"]}
    results=[];seen=set()
    for s in samples:
        key=(s["platform"],s["fixture"],s["format"],s["settings"])
        if key in seen:raise ValueError("Duplicate comparison "+str(key))
        seen.add(key)
        if not all(isinstance(s.get(k),str) and s[k].strip() for k in ("platform","fixture","format","settings","date")):raise ValueError("Required sample metadata missing")
        seconds=s.get("seconds")
        if not isinstance(seconds,(int,float)) or not math.isfinite(seconds) or seconds<0:raise ValueError("Invalid duration")
        ref=rows[(s["fixture"],s["format"])];inv=inventory[s["fixture"]];inp=file(corpus,inv["path"])
        if sha(inp)!=inv["sha256"] or s["inputSha256"]!=inv["sha256"]:raise ValueError("Source mismatch")
        fmt={"image/jpeg":"JPEG","image/png":"PNG","image/webp":"WEBP","image/avif":"AVIF"}[s["format"]]
        old=ref["advanced"];row={"platform":s["platform"],"fixture":s["fixture"],"format":s["format"],"settings":s["settings"],"date":s["date"],"seconds":seconds,"inputSha256":inv["sha256"]}
        if old["status"]!="qualified":row.update(status="baseline-not-qualified");results.append(row);continue
        ours=file(corpus,old["outputPath"])
        if sha(ours)!=old["sha256"]:raise ValueError("YorpHives output hash mismatch")
        current=score(inp,ours,fmt,floor)
        try:
            rival=score(inp,file(exports,s["output"]),fmt,floor)
            ratio=current["bytes"]/rival["bytes"] if current["qualified"] and rival["qualified"] else None
            row.update(status="comparable" if ratio is not None else "not-quality-equivalent",yorphives=current,competitor=rival,sizeRatio=ratio)
        except (OSError,ValueError) as e:row.update(status="rejected",reason=str(e))
        results.append(row)
    ratios=[r["sizeRatio"] for r in results if r["status"]=="comparable"]
    summary={"samples":len(results),"comparable":len(ratios),"yorphivesSmaller":sum(x<1 for x in ratios),"competitorSmaller":sum(x>1 for x in ratios),"equal":sum(x==1 for x in ratios),"medianSizeRatio":statistics.median(ratios) if ratios else None}
    a.output.write_text(json.dumps({"summary":summary,"results":results,"scope":"Same dimensions and minimum quality floor, not identical perceptual quality; elapsed timings not normalized."},indent=2))
    print(json.dumps(summary))
if __name__=="__main__":main()
