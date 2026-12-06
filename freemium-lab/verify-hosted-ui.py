"""Verify exact preview files, including eventual branch-alias propagation."""
import hashlib,json,pathlib,re,sys,time,urllib.request,urllib.parse
site=pathlib.Path(sys.argv[1])
app,alias=sys.argv[2:4]
target=sys.argv[4]
if target.endswith(".log"):
    log=pathlib.Path(target).read_text()
    matches=re.findall(r"Deployment complete![^\n]*?(https://[a-f0-9]+\.yorphives-freemium-review\.pages\.dev)",log)
    if len(set(matches))!=1:raise SystemExit("Could not identify exact immutable deployment")
    target=matches[0]
assert re.fullmatch(r"https://[a-f0-9]+\.yorphives-freemium-review\.pages\.dev",target),target
assert re.fullmatch(r"https://review-[a-z0-9-]+\.yorphives-freemium-review\.pages\.dev",alias),alias
paths=["yh-ui/identity.json","yh-ui/tool-shell.js","yh-ui/tool-shell.css","yh-ui/legal.html"]
if app=="toolkit":paths.extend(["index.html","yh-ui/toolkit-index.css"])
expected={p:hashlib.sha256((site/p).read_bytes()).hexdigest() for p in paths}
identity=json.loads((site/paths[0]).read_text())
assert identity["app"]==app and identity["schema"]==3 and identity["previewOnly"] is True and identity["processingAssetsPreserved"] is True
for origin in (target,alias):
    for attempt in range(1,9):
        failures=[]
        for p in paths:
            try:
                url=origin+"/"+p+"?verify="+expected[p][:16]+"-"+str(attempt)
                request=urllib.request.Request(url,headers={"Cache-Control":"no-cache","Pragma":"no-cache","User-Agent":"YorpHives-Preview-Verify/1"})
                with urllib.request.urlopen(request,timeout=12) as response:
                    body=response.read(4*1024*1024)
                    if urllib.parse.urlsplit(response.url).netloc!=urllib.parse.urlsplit(origin).netloc:raise ValueError("Unexpected redirect")
                    actual=hashlib.sha256(body).hexdigest()
                    if actual!=expected[p]:
                        detail=""
                        if p.endswith("identity.json"):
                            try:
                                m=json.loads(body)
                                detail=" returned app="+str(m.get("app"))+" schema="+str(m.get("schema"))
                            except ValueError:detail=" invalid JSON"
                        failures.append(p+" expected "+expected[p][:12]+" got "+actual[:12]+detail)
            except Exception as exc:failures.append(p+" "+str(exc)[:200])
        if not failures:
            print("EXACT HOSTED UI VERIFIED",app,origin,flush=True)
            break
        print("Verification attempt",attempt,origin,failures,flush=True)
        if attempt==8:raise SystemExit("Hosted UI does not match verified artifact: "+origin)
        time.sleep(min(2**attempt,15))
