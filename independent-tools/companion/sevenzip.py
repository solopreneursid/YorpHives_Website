"""Linux-only local 7z-to-ZIP companion candidate. Uses installed libarchive.
No filesystem extraction, no bundled native binary, no encrypted/special entries."""
import argparse, ctypes as ct, ctypes.util, os, re, resource, stat, tempfile, zipfile
from pathlib import Path
MAX=32*1024*1024
def safe_name(name):
    if not name or len(name)>240 or name.startswith('/') or re.search(r'[\\:\x00-\x1f\x7f]',name) or any(x in ('','.','..','__proto__','constructor','prototype') for x in name.split('/')):
        raise ValueError('Unsafe archive pathname')
    return re.sub(r'[^a-zA-Z0-9._-]','_',name.rsplit('/',1)[-1])[:100] or 'file'
def convert(source,destination):
    source=Path(source);destination=Path(destination)
    info=source.stat()
    if not stat.S_ISREG(info.st_mode) or not 6<=info.st_size<=12*1024*1024:raise ValueError('Choose a regular 7z archive up to 12 MB')
    with source.open('rb') as f: data=f.read(12*1024*1024+1)
    if len(data)>12*1024*1024 or not data.startswith(b'7z\xbc\xaf\x27\x1c'):raise ValueError('Invalid 7z signature or size')
    name=ctypes.util.find_library('archive')
    if not name:raise RuntimeError('Install a maintained system libarchive package')
    lib=ct.CDLL(name);ptr=ct.c_void_p
    def api(n,r,*args):
        f=getattr(lib,n);f.restype=r;f.argtypes=list(args);return f
    new=api('archive_read_new',ptr);support=api('archive_read_support_format_7zip',ct.c_int,ptr);openmem=api('archive_read_open_memory',ct.c_int,ptr,ptr,ct.c_size_t)
    next_header=api('archive_read_next_header',ct.c_int,ptr,ct.POINTER(ptr));read=api('archive_read_data',ct.c_ssize_t,ptr,ptr,ct.c_size_t);free=api('archive_read_free',ct.c_int,ptr)
    pathname=api('archive_entry_pathname_utf8',ct.c_char_p,ptr);kind=api('archive_entry_filetype',ct.c_uint,ptr);size=api('archive_entry_size',ct.c_int64,ptr);encrypted=api('archive_entry_is_encrypted',ct.c_int,ptr);link=api('archive_entry_hardlink',ct.c_char_p,ptr);symlink=api('archive_entry_symlink',ct.c_char_p,ptr)
    handle=new()
    if not handle:raise MemoryError('Cannot allocate archive reader')
    temp=None
    try:
        buf=ct.create_string_buffer(data);chunk=ct.create_string_buffer(65536)
        if support(handle)!=0 or openmem(handle,buf,len(data))!=0:raise ValueError('Cannot open 7z archive')
        fd,temp=tempfile.mkstemp(prefix='.yh-7z-',suffix='.zip',dir=destination.parent);os.close(fd)
        total=count=headers=0;seen=set()
        with zipfile.ZipFile(temp,'w',compression=zipfile.ZIP_STORED) as out:
            while True:
                entry=ptr();code=next_header(handle,ct.byref(entry))
                if code==1:break
                if code!=0 or not entry:raise ValueError('Damaged or unsupported 7z entry')
                headers+=1
                if headers>1000:raise ValueError('Archive header limit exceeded')
                raw=pathname(entry)
                if raw is None:raise ValueError('Unsupported pathname encoding')
                path=raw.decode('utf-8','strict');mode=kind(entry);base=safe_name(path.rstrip('/') if mode==stat.S_IFDIR else path)
                if path in seen or encrypted(entry)!=0 or link(entry) or symlink(entry):raise ValueError('Duplicate, encrypted or linked entry')
                seen.add(path)
                if mode==stat.S_IFDIR:
                    if size(entry)!=0:raise ValueError('Invalid directory')
                    continue
                n=size(entry)
                if mode!=stat.S_IFREG or n<0 or n>12*1024*1024 or count>=500 or total+n>MAX:raise ValueError('Unsupported entry or expansion limit')
                count+=1;actual=0
                with out.open(f'{count:03d}-{base}','w') as dest:
                    while True:
                        got=read(handle,chunk,len(chunk))
                        if got<0:raise ValueError('Archive decoding or checksum failed')
                        if got==0:break
                        actual+=got
                        if actual>n or total+actual>MAX:raise ValueError('Expansion exceeds declared budget')
                        dest.write(chunk.raw[:got])
                if actual!=n:raise ValueError('Truncated entry')
                total+=actual
        if not count:raise ValueError('No regular files')
        with zipfile.ZipFile(temp) as check:
            if check.testzip() is not None or len(check.infolist())!=count:raise ValueError('Output verification failed')
        os.link(temp,destination) # atomic publication; never overwrite an existing path
        return count,total
    finally:
        free(handle)
        if temp:os.unlink(temp)
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('source');p.add_argument('destination');a=p.parse_args()
    resource.setrlimit(resource.RLIMIT_AS,(512*1024*1024,512*1024*1024));resource.setrlimit(resource.RLIMIT_CPU,(30,30));resource.setrlimit(resource.RLIMIT_FSIZE,(34*1024*1024,34*1024*1024))
    try:
        n,total=convert(a.source,a.destination);print(f'{n} verified files, {total} bytes')
    except (ValueError,OSError,RuntimeError,MemoryError) as e:raise SystemExit(str(e))
