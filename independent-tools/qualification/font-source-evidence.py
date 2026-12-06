"""Collect exact Liberation 1.07.4 source release for font compliance review; do not publish."""
import hashlib,json,pathlib,tarfile,urllib.request,io,re
root=pathlib.Path(__file__).resolve().parent
out=root/'evidence'/'font-source'
out.mkdir(parents=True,exist_ok=True)
base='https://deb.debian.org/debian/pool/main/f/fonts-liberation/'
def fetch(name,limit):
    with urllib.request.urlopen(base+name,timeout=45) as f:
        data=f.read(limit+1)
    if not data or len(data)>limit:raise ValueError('Source response outside bounds')
    return data
name='fonts-liberation_1.07.4.orig.tar.gz'
dsc=fetch('fonts-liberation_1.07.4-11.dsc',32768)
data=fetch(name,8*1024*1024)
# Independently published Debian package MD5 and byte count identify the historical archive.
if len(data)!=2937949 or hashlib.md5(data).hexdigest()!='29e1482c6e568503138f7420597e635d':
    raise ValueError('Historical source archive differs from published Debian record')
sha=hashlib.sha256(data).hexdigest()
# The DSC itself is not independently signature-verified here. Record it for review.
match=re.search(rb'^\s*([0-9a-f]{64})\s+2937949\s+fonts-liberation_1\.07\.4\.orig\.tar\.gz\s*$',dsc,re.M)
if not match or match.group(1).decode()!=sha:raise ValueError('DSC SHA-256 mismatch')
with tarfile.open(fileobj=io.BytesIO(data),mode='r:gz') as tar:
    members=tar.getmembers()
    paths=[m.name for m in members]
    if not any(p.endswith('/Makefile') for p in paths) or not any(p.endswith('/COPYING') for p in paths):
        raise ValueError('Source build instructions or license missing')
    sfd=[p for p in paths if p.lower().endswith('.sfd')]
    if len(sfd)<4:raise ValueError('Expected editable font sources missing')
expected={'LiberationSans-Bold.ttf':'ee2371540417ffbc652745b059effa260430179f','LiberationSans-BoldItalic.ttf':'42b5717ddb92dc6e85edc72fb5c3a798b380902e','LiberationSans-Italic.ttf':'0cf61263494608cbf1fccecce606bc01a247d1e4','LiberationSans-Regular.ttf':'366d1489cdde3523e488ed1ee85583618fb0c120'}
fontdir=root.parent/'qualification-dist'/'assets'/'pdfjs'/'standard_fonts'
fonts=[]
for filename,gitsha in expected.items():
    b=(fontdir/filename).read_bytes()
    actual=hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
    if actual!=gitsha:raise ValueError('PDF.js font differs from exact upstream release: '+filename)
    fonts.append({'file':filename,'gitBlobSha':actual,'sha256':hashlib.sha256(b).hexdigest()})
(out/name).write_bytes(data);(out/'fonts-liberation_1.07.4-11.dsc').write_bytes(dsc)
report={'sourceUrl':base+name,'sha256':sha,'sourceBytes':len(data),'editableFontSources':len(sfd),'pdfjsFonts':fonts,'sourceVersion':'1.07.4','pdfjsRevision':'0a4153349dc473ba950fc17941c5ca7eda43c1de','dscSignatureVerified':False,'releaseApproved':False,'remaining':'Review source correspondence and provide the actual source archive and applicable license with future public distribution; no legal approval asserted.'}
(out/'font-source-report.json').write_text(json.dumps(report,indent=2))
print('FONT SOURCE EVIDENCE',json.dumps(report))
