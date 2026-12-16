import numpy as np
from PIL import Image
rng=np.random.default_rng(5)
def fnoise(h,w,fx,fy,beta=1.6,lo=0.0):
    """periodic noise; fx,fy = corner frequency (cycles per tile) along x and y, falls off as 1/f^beta above it"""
    n=np.fft.rfft2(rng.standard_normal((h,w)).astype(np.float32))
    ky=np.fft.fftfreq(h)[:,None]*h; kx=np.fft.rfftfreq(w)[None,:]*w
    k=np.sqrt((kx/fx)**2+(ky/fy)**2)
    a=1/(1+k**2)**(beta/2+0.5)
    a[0,0]=0
    if lo: a*=(k>lo)
    x=np.fft.irfft2(n*a,s=(h,w)); x-=x.mean(); x/=x.std()
    return x.astype(np.float32)
def s01(x,k=2.6): return np.clip(x/(2*k)+0.5,0,1)
# wall height: 1.2 m tile, 3072 px
N=3072
mid=fnoise(N,N,10,10,1.9); fine=fnoise(N,N,170,170,1.5)
h=mid*0.75+fine*0.28
Image.fromarray((s01(h/h.std(),3.2)*65535).astype(np.uint16)).save('wall_h.png')
# unevenness + edge wobble over the whole wall (5.1 x 2.78 m)
u=fnoise(768,1408,4,3,1.6); wb=fnoise(768,1408,22,4,1.4)
Image.fromarray(np.stack([s01(u)*255,s01(wb)*255,s01(fnoise(768,1408,2,2,1.5))*255],-1).astype(np.uint8)).save('wall_u.png')
# teak: 3.6 x 0.66 m
W,H=8192,1536
big=fnoise(H,W,1.6,7,1.7); warp=fnoise(H,W,2.2,3,1.9)
yy=np.arange(H)[:,None]/H
rings=np.sin((yy*34+warp*0.95+big*0.8)*2*np.pi*0.5)
fib=fnoise(H,W,10,260,1.2); pore=fnoise(H,W,26,520,0.9)
t=0.50+0.105*rings+0.12*big+0.085*fib
t=np.clip(t,0,1)
c=np.array([[0x5d,0x36,0x1d],[0x86,0x55,0x30],[0xa8,0x74,0x46],[0xc3,0x92,0x62]],np.float32)
p=np.array([0.12,0.42,0.66,0.95])
img=np.stack([np.interp(t,p,c[:,i]) for i in range(3)],-1)
dark=np.clip((pore-1.15)/1.2,0,1)[...,None]
img=img*(1-0.42*dark)
Image.fromarray(np.clip(img,0,255).astype(np.uint8)).save('teak.jpg',quality=93)
hh=0.5+0.08*fib-0.35*dark[...,0]
Image.fromarray((np.clip(hh,0,1)*255).astype(np.uint8)).save('teak_h.png')
print('ok')
