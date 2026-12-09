"""Independent SciPy polyphase reference; reads standard PCM16 from stdin."""
import sys,io,wave,math
import numpy as np
from scipy.signal import resample_poly
target=int(sys.argv[1])
with wave.open(io.BytesIO(sys.stdin.buffer.read()),'rb') as w:
    assert w.getnchannels()==1 and w.getsampwidth()==2
    rate=w.getframerate()
    source=np.frombuffer(w.readframes(w.getnframes()),dtype='<i2').astype(np.float64)
g=math.gcd(rate,target)
out=resample_poly(source,target//g,rate//g,window=('kaiser',8.6))
sys.stdout.buffer.write(np.clip(np.rint(out),-32768,32767).astype('<i2').tobytes())
