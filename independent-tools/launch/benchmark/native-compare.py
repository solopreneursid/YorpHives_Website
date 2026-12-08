"""Independent command-line WebP/JPEG comparator; same immutable source corpus and quality floor.
Not a commercial web service comparison. Never upload files."""
import argparse,hashlib,json,pathlib,subprocess,time,importlib.util
from PIL import Image
spec=importlib.util.spec_from_file_location("metrics",pathlib.Path(__file__).parents[2]/"reference"/"compare-competitor.py")
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def main():
 p=argparse.ArgumentParser();p.add_argument("corpus_root");p.add_argument("out");a=p.parse_args();root=pathlib.Path(a.corpus_root)/"_temp";corpus=root/"benchmark-corpus";out=pathlib.Path(a.out);out.mkdir(parents=True,exist_ok=True)
 baseline=json.loads((root/"quality-benchmark.json").read_text());floor=baseline["qualityFloor"];assert floor=={"ssim":.96,"psnr":32,"alphaRmse":2}
 inv={r["id"]:r for r in baseline["fixtureInventory"]};rows=[];Image.MAX_IMAGE_PIXELS=4_000_000
 version=subprocess.check_output(["cwebp","-version"],text=True).strip()
 def score(src,output,fmt):
  with Image.open(src) as x,Image.open(output) as y:
   if x.size!=y.size or y.format!=fmt:raise ValueError("Incorrect format or dimensions")
   values=m.metrics(x,y)
  return {"bytes":output.stat().st_size,"sha256":sha(output),"metrics":values,"qualified":all([values["ssim"]>=floor["ssim"],values["psnr"]>=floor["psnr"],values["alphaRmse"]<=floor["alphaRmse"]])}
 for row in baseline["rows"]:
  if row["format"] not in ("image/webp","image/jpeg"):continue
  ident=row["fixture"];source=corpus/inv[ident]["path"];assert sha(source)==inv[ident]["sha256"];adv=row["advanced"];assert adv["status"]=="qualified";ours=corpus/adv["outputPath"];assert sha(ours)==adv["sha256"]
  webp=row["format"]=="image/webp";fmt="WEBP" if webp else "JPEG";attempts=[]
  for quality in ([96,90,82,74,66,58,"lossless"] if webp else [96,90,82,74,66,58]):
   dest=out/(ident+"-"+str(quality)+(".webp" if webp else ".jpg"));start=time.perf_counter()
   if webp:subprocess.run(["cwebp","-quiet",*(["-lossless","-z","6"] if quality=="lossless" else ["-q",str(quality),"-m","6"]),str(source),"-o",str(dest)],check=True,timeout=30)
   else:
    with Image.open(source) as im:im.convert("RGB").save(dest,format="JPEG",quality=quality,optimize=True)
   attempts.append({"quality":quality,"seconds":time.perf_counter()-start,"file":dest.name,**score(source,dest,fmt)})
  current=score(source,ours,fmt);eligible=[x for x in attempts if x["qualified"]];best=min(eligible,key=lambda x:x["bytes"]) if eligible else None
  rows.append({"fixture":ident,"format":row["format"],"inputSha256":inv[ident]["sha256"],"reference":"libwebp cwebp "+version if webp else "Pillow JPEG encoder","yorphives":current,"referenceBest":best,"attempts":attempts,"sizeRatio":current["bytes"]/best["bytes"] if current["qualified"] and best else None})
 ratios=[r["sizeRatio"] for r in rows if r["sizeRatio"] is not None];summary={"cases":len(rows),"comparable":len(ratios),"yorphivesSmaller":sum(v<1 for v in ratios),"referenceSmaller":sum(v>1 for v in ratios),"equal":sum(v==1 for v in ratios)}
 (out/"comparison.json").write_text(json.dumps({"scope":"Synthetic fixtures; same minimum quality floor, not identical subjective quality. Native independent implementations, not commercial site outputs.","summary":summary,"rows":rows},indent=2))
 print("INDEPENDENT NATIVE BENCHMARK",json.dumps(summary))
 if len(rows)!=11 or not ratios:raise SystemExit("Incomplete comparison")
if __name__=="__main__":main()
