#!/usr/bin/env bash
set -euo pipefail
out="$1"
mkdir -p "$out"
cd "$out"
base=https://deb.debian.org/debian/pool/main/f/fonts-liberation
for f in fonts-liberation_1.07.4-11.dsc fonts-liberation_1.07.4.orig.tar.gz fonts-liberation_1.07.4-11.debian.tar.xz; do
  curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' --max-time 90 --max-filesize 10000000 "$base/$f" -o "$f"
done
gpgv --keyring /usr/share/keyrings/debian-keyring.gpg fonts-liberation_1.07.4-11.dsc > signature.log 2>&1
python3 - <<'PY'
import pathlib,re,hashlib,json,tarfile
p=pathlib.Path("fonts-liberation_1.07.4-11.dsc")
s=p.read_text()
m=re.search(r'^Checksums-Sha256:\n((?: [0-9a-f]{64} [0-9]+ [^\n]+\n)+)',s,re.M)
if not m:raise SystemExit("No SHA256 source checksums")
expected={"fonts-liberation_1.07.4.orig.tar.gz","fonts-liberation_1.07.4-11.debian.tar.xz"}
verified=[]
for row in m.group(1).splitlines():
 digest,size,name=row.split()
 if name not in expected:raise SystemExit("Unexpected archive "+name)
 data=pathlib.Path(name).read_bytes()
 if len(data)!=int(size) or hashlib.sha256(data).hexdigest()!=digest:raise SystemExit("Source checksum mismatch")
 verified.append({"file":name,"sha256":digest,"size":int(size)})
if {x["file"] for x in verified}!=expected:raise SystemExit("Incomplete source")
with tarfile.open("fonts-liberation_1.07.4.orig.tar.gz") as t:
 names=t.getnames()
 if not any(x.lower().endswith(".sfd") for x in names):raise SystemExit("No preferred font source found")
 inventory={"preferredSourceFiles":sum(x.lower().endswith(".sfd") for x in names),"licenseCandidates":[x for x in names if "license" in x.lower() or x.lower().endswith("copying")]}
pathlib.Path("source-evidence.json").write_text(json.dumps({"source":"Debian signed source package 1:1.07.4-11","signatureVerified":True,"archives":verified,"inventory":inventory,"exactPdfjsBinaryCorrespondence":False,"distributionApproved":False},indent=2))
print("FONT SOURCE EVIDENCE",json.dumps(inventory))
PY
