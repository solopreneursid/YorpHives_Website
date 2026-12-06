"""Offline evaluator for outputs manually obtained through permitted competitor workflows.
Install Pillow and numpy. Inputs are the original synthetic corpus and downloaded image outputs.
Do not automate uploads to third-party services. Compare only identical dimensions and formats.
"""
import argparse, hashlib, json, pathlib, math
import numpy as np
from PIL import Image

def metrics(a,b):
    a=np.asarray(a.convert('RGBA'),dtype=np.float64);b=np.asarray(b.convert('RGBA'),dtype=np.float64)
    if a.shape!=b.shape:raise ValueError('Dimensions changed')
    aa=a[:,:,3:4]/255;ab=b[:,:,3:4]/255
    white=a[:,:,:3]*aa+255*(1-aa);white_b=b[:,:,:3]*ab+255*(1-ab)
    black=a[:,:,:3]*aa;black_b=b[:,:,:3]*ab
    error=(np.mean((white-white_b)**2)+np.mean((black-black_b)**2))/2
    lum=white@np.array([.2126,.7152,.0722]);lum_b=white_b@np.array([.2126,.7152,.0722])
    vals=[]
    for y in range(0,a.shape[0],8):
        for x in range(0,a.shape[1],8):
            u=lum[y:y+8,x:x+8];v=lum_b[y:y+8,x:x+8];mx=u.mean();my=v.mean()
            vals.append(((2*mx*my+6.5025)*(2*np.mean((u-mx)*(v-my))+58.5225))/((mx*mx+my*my+6.5025)*(u.var()+v.var()+58.5225)))
    return {'ssim':float(np.mean(vals)),'psnr':99 if error==0 else float(10*math.log10(65025/error)),'alphaRmse':float(np.sqrt(np.mean((a[:,:,3]-b[:,:,3])**2)))}

def main():
    p=argparse.ArgumentParser();p.add_argument('original',type=pathlib.Path);p.add_argument('output',type=pathlib.Path);p.add_argument('--platform',required=True);p.add_argument('--settings',required=True);p.add_argument('--seconds',type=float,required=True);args=p.parse_args()
    if not math.isfinite(args.seconds) or args.seconds<0:raise ValueError('Invalid elapsed time')
    Image.MAX_IMAGE_PIXELS=4_000_000
    for f in [args.original,args.output]:
        if f.stat().st_size>20*1024*1024:raise ValueError('Input too large')
    with Image.open(args.original) as original,Image.open(args.output) as output:
        if original.width*original.height>4_000_000 or output.width*output.height>4_000_000:raise ValueError('Pixel budget exceeded')
        if getattr(original,'n_frames',1)!=1 or getattr(output,'n_frames',1)!=1:raise ValueError('Animated images unsupported')
        if output.format=='JPEG' and original.convert('RGBA').getchannel('A').getextrema()!=(255,255):raise ValueError('JPEG transparency is not comparable')
        m=metrics(original,output)
        print(json.dumps({'platform':args.platform,'settings':args.settings,'seconds':args.seconds,'inputSha256':hashlib.sha256(args.original.read_bytes()).hexdigest(),'outputSha256':hashlib.sha256(args.output.read_bytes()).hexdigest(),'inputBytes':args.original.stat().st_size,'outputBytes':args.output.stat().st_size,'format':output.format,'metrics':m,'qualified':m['ssim']>=.96 and m['psnr']>=32 and m['alphaRmse']<=2},indent=2))
if __name__=='__main__':main()
