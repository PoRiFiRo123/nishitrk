"""Mix light passes the way the website will, for previews."""
import OpenEXR, numpy as np, sys
from PIL import Image
def load(p):
    with OpenEXR.File(p) as f:
        ch=f.channels(); k='RGB' if 'RGB' in ch else [c for c in ch if c.endswith('RGB') or c.endswith('RGBA')][0]
        return np.nan_to_num(ch[k].pixels[...,:3].astype(np.float32))
def tm(x):
    # filmic-ish curve, same as the shader
    a,b,c,d,e=2.51,0.03,2.43,0.59,0.14
    x=np.maximum(x,0)*0.62
    return np.clip((x*(a*x+b))/(x*(c*x+d)+e),0,1)
def enc(x): return np.where(x<=0.0031308,12.92*x,1.055*np.power(np.maximum(x,1e-9),1/2.4)-0.055)
def hexl(h):
    h=h.lstrip('#'); c=np.array([int(h[i:i+2],16)/255 for i in (0,2,4)]); return np.where(c<=0.04045,c/12.92,((c+0.055)/1.055)**2.4)
def mix(passes,weights):
    out=0
    for k,(col,g) in weights.items():
        if k in passes: out=out+passes[k]*np.array(hexl(col))*g
    return out
def save(x,p): Image.fromarray((enc(tm(x))*255+0.5).astype(np.uint8)).save(p,quality=92)
