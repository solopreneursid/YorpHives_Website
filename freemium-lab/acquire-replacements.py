"""Reproducibly acquire pinned replacement candidates, without executing upstream code."""
import hashlib, json, pathlib, subprocess, tempfile
root=pathlib.Path(__file__).resolve().parent
out=root/"replacement-snapshots"
out.mkdir(exist_ok=True)
results=[]
for item in json.loads((root/"replacement-upstreams.json").read_text()):
    with tempfile.TemporaryDirectory() as temp:
        subprocess.run(["git","init","--quiet",temp],check=True)
        subprocess.run(["git","-C",temp,"fetch","--depth=1","--no-tags","https://github.com/"+item["repository"]+".git",item["sha"]],check=True,timeout=180)
        assert subprocess.check_output(["git","-C",temp,"rev-parse","FETCH_HEAD"],text=True).strip()==item["sha"]
        names=subprocess.check_output(["git","-C",temp,"ls-tree","--name-only",item["sha"]],text=True).splitlines()
        assert any(x.upper().startswith(("LICENSE","COPYING")) for x in names),item["id"]
        path=out/(item["id"]+"-"+item["sha"][:12]+".tar.gz")
        with path.open("wb") as f:
            subprocess.run(["git","-C",temp,"archive","--format=tar.gz",item["sha"]],stdout=f,check=True,timeout=180)
        h=hashlib.sha256()
        with path.open("rb") as f:
            while chunk:=f.read(1024*1024): h.update(chunk)
        results.append({**item,"bytes":path.stat().st_size,"sha256":h.hexdigest(),"status":"acquired-not-qualified"})
        print("REPLACEMENT SOURCE ACQUIRED",item["id"],path.stat().st_size,flush=True)
(out/"evidence.json").write_text(json.dumps(results,indent=2))
