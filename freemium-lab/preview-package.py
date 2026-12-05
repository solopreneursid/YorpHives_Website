"""Integrity checks and fail-closed packaging for isolated application previews."""
import hashlib,json,pathlib,sys,tarfile,time,urllib.request
MAX=25*1024*1024
def validate(site,name):
    site=pathlib.Path(site)
    for required in ["index.html","review.html","UPSTREAM-LICENSE.txt","replacement-source.json","_headers","robots.txt"]:
        assert (site/required).is_file(),required
    m=json.loads((site/"replacement-source.json").read_text())
    assert m["app"]==name and m["productionApproved"] is False
    assert "noindex" in (site/"_headers").read_text()
    for p in site.rglob("*"):
        assert not p.is_symlink(),str(p)
        if p.is_file(): assert p.stat().st_size<=MAX,str(p)
def digest(p):
    with p.open("rb") as f:return hashlib.file_digest(f,"sha256").hexdigest()
mode=sys.argv[1]
if mode=="pack":
    site,out,name=pathlib.Path(sys.argv[2]),pathlib.Path(sys.argv[3]),sys.argv[4]
    validate(site,name);out.mkdir(parents=True,exist_ok=True)
    archive=out/"site.tar.gz"
    with tarfile.open(archive,"w:gz") as t:t.add(site,arcname=".")
    (out/"SHA256").write_text(digest(archive)+"\n")
elif mode=="unpack":
    bundle,site,name=pathlib.Path(sys.argv[2]),pathlib.Path(sys.argv[3]),sys.argv[4]
    archive=bundle/"site.tar.gz"
    assert digest(archive)==(bundle/"SHA256").read_text().strip()
    site.mkdir(parents=True,exist_ok=False)
    with tarfile.open(archive) as t:t.extractall(site,filter="data")
    validate(site,name)
elif mode=="verify-host":
    name=sys.argv[2];sources=json.loads(pathlib.Path(sys.argv[3]).read_text())
    expected=next(x for x in sources if x["id"]==name)
    origin="https://review-extra-"+name+".yorphives-freemium-review.pages.dev"
    last=None
    for _ in range(6):
        try:
            with urllib.request.urlopen(origin+"/replacement-source.json",timeout=15) as r:
                m=json.load(r)
                assert m["source"]==expected and m["app"]==name and m["productionApproved"] is False
            with urllib.request.urlopen(origin+"/",timeout=15) as r:
                assert r.status==200 and b"Preview" in r.read(5000000)
            print("HOSTED PREVIEW VERIFIED",name);break
        except Exception as e:last=e;time.sleep(5)
    else:raise RuntimeError("Preview not reachable or source mismatch") from last
else:raise SystemExit("Unsupported operation")
