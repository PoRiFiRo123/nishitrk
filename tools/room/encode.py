"""Linear EXR light passes -> sRGB-encoded WebP the page can load, plus a manifest with the scales."""
import json, os, sys, cv2, numpy as np
from PIL import Image
from comp import load, enc
import OpenEXR
SRC=sys.argv[1]; OUT=sys.argv[2]; os.makedirs(OUT,exist_ok=True)
LUM=np.array([0.2126,0.7152,0.0722],np.float32)
def p(v,l): return f'{SRC}/{v}_{l}.exr'
man={'scale':{}}
def scale_for(a,q=99.6): return 1/float(np.percentile(a.max(-1) if a.ndim==3 else a,q))
# one scale per light, shared by every view, so crops and the wide picture always match
S={}
def get_scale(l,q):
    for v in ('master','tall'):
        if os.path.exists(p(v,l)): S[l]=scale_for(load(p(v,l)),q); break
for l,q in (('sky',99.7),('sun',98.5),('gold',98.5),('bulb',99.0),('monitor',99.6),('frame',99.6),('phone',99.6),('bike',99.6)): get_scale(l,q)
# the page's light gains were tuned on these, so they stay fixed
for k,v in {'sky':1.25183,'sun':0.65473,'gold':0.57723,'bulb':0.29907,'frame':36.46967,'phone':2.3379}.items(): print('scale',k,'master would be',round(S.get(k,0),5),'kept',v); S[k]=v
for l in('b1','b2','b3','b4'): S[l]=S['bulb']
man['scale']={k:round(v,5) for k,v in S.items()}
def to8(a): return (enc(np.clip(a,0,1))*255+0.5).astype(np.uint8)
def rgb(v,l,w,q,name=None):
    if not os.path.exists(p(v,l)): print('missing',v,l); return
    a=load(p(v,l))*S[l]; h=int(round(a.shape[0]*w/a.shape[1]))
    if a.shape[1]!=w: a=cv2.resize(a,(w,h),interpolation=cv2.INTER_AREA if w<a.shape[1] else cv2.INTER_CUBIC)
    f=f'{OUT}/{name or v+"-"+l}.webp'; Image.fromarray(to8(a)).save(f,quality=q,method=6); print(f.split('/')[-1],a.shape,os.path.getsize(f)//1024,'KB')
def atlas(v,ls,w,h,q,name):
    """four grey passes in one picture, 2x2"""
    A=np.zeros((h,w),np.uint8)
    for i,l in enumerate(ls):
        if not l or not os.path.exists(p(v,l)): continue
        a=(load(p(v,l))@LUM)*S[l]; a=cv2.resize(a,(w//2,h//2),interpolation=cv2.INTER_AREA)
        A[(i//2)*(h//2):(i//2+1)*(h//2),(i%2)*(w//2):(i%2+1)*(w//2)]=to8(a)
    f=f'{OUT}/{name}.webp'; Image.fromarray(A).convert('RGB').save(f,quality=q,method=6); print(name,A.shape,os.path.getsize(f)//1024,'KB')
def dims(v,w):
    a=load(p(v,'sky')); return w,int(round(a.shape[0]*w/a.shape[1]/2))*2
QL=int(os.environ.get('QL','87'))
what=sys.argv[3].split(',') if len(sys.argv)>3 else ['wide','tall','crops','pend']
WQ=int(os.environ.get('WQ','2400')); WM=int(os.environ.get('WM','1600')); TQ=int(os.environ.get('TQ','1080')); CQ=int(os.environ.get('CQ','1240'))
if 'wide' in what:
    for w,tag in ((WQ,'wide'),(WM,'widem')):
        W,H=dims('master',w)
        for l in('sky','sun','gold','bulb'):
            if os.path.exists(p('master',l)):
                a=load(p('master',l))*S[l]; a=cv2.resize(a,(W,H),interpolation=cv2.INTER_AREA); f=f'{OUT}/{tag}-{l}.webp'; Image.fromarray(to8(a)).save(f,quality=QL,method=6); print(tag,l,a.shape,os.path.getsize(f)//1024,'KB')
        atlas('master',('b1','b2','b3','b4'),W,H,78,tag+'-swing'); atlas('master',('monitor','frame','phone','bike'),W,H,80,tag+'-glow')
        man[tag]=[W,H]
if 'tall' in what:
    W,H=dims('tall',TQ)
    for l in('sky','sun','gold','bulb'):
        if os.path.exists(p('tall',l)):
            a=load(p('tall',l))*S[l]; a=cv2.resize(a,(W,H),interpolation=cv2.INTER_AREA); f=f'{OUT}/tall-{l}.webp'; Image.fromarray(to8(a)).save(f,quality=QL,method=6); print('tall',l,a.shape,os.path.getsize(f)//1024,'KB')
    atlas('tall',('b1','b2','b3','b4'),W,H,78,'tall-swing'); atlas('tall',('monitor','frame','phone',None),W,H,80,'tall-glow'); man['tall']=[W,H]
if 'crops' in what:
    for v in('frame','phone','bulb','monitor','bike','pi'):
        for l in('sky','sun','bulb'): rgb(v,l,CQ,QL)
    man['crop']=[CQ,CQ]
if 'pend' in what:
    for l in('sky','sun','gold','bulb'):
        f_=p('pendant',l)
        if not os.path.exists(f_): continue
        with OpenEXR.File(f_) as f: A=np.nan_to_num(f.channels()['RGBA'].pixels.astype(np.float32))
        al=np.clip(A[...,3],0,1); c=A[...,:3]
        if l=='bulb': c=np.clip(c/30,0,1)          # the glass itself is the lamp
        else: c=c*S[l]
        c=np.where(al[...,None]>1e-3,c/np.maximum(al[...,None],1e-3),0)
        im=np.dstack([to8(c),(al*255+0.5).astype(np.uint8)]); W,H=360,720
        im=cv2.resize(im,(W,H),interpolation=cv2.INTER_AREA); Image.fromarray(im,'RGBA').save(f'{OUT}/pend-{l}.webp',quality=88,method=6); print('pend',l,os.path.getsize(f'{OUT}/pend-{l}.webp')//1024,'KB')
    man['pend']=[360,720]
if os.path.exists(SRC+'/depth.npy'):
    d=np.load(SRC+'/depth.npy'); d=cv2.GaussianBlur(d,(0,0),1.1); Image.fromarray((np.clip(d/0.66,0,1)*255).astype(np.uint8)).convert('RGB').save(f'{OUT}/depth.webp',lossless=True); man['depth']=[-1.8,1.8,0.28,2.58]
old={}
if os.path.exists(f'{OUT}/room.json'): old=json.load(open(f'{OUT}/room.json'))
old.update(man)
if os.path.exists(SRC+'/meta.json'): old['meta']=json.load(open(SRC+'/meta.json'))
json.dump(old,open(f'{OUT}/room.json','w'),indent=1); print(man)
