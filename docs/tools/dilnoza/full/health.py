import json,numpy as np
from PIL import Image
from scipy.interpolate import LinearNDInterpolator
from scipy.ndimage import gaussian_filter
g=json.load(open('geo0.json'));P=np.array(g['face']['v']).reshape(-1,3);U=np.array(json.load(open('faceuv.json'))).reshape(-1,2)%1
inner=set(json.load(open('mouth.json'))['inner']);q=np.array([i for i in range(len(P)) if i not in inner and P[i,2]>.055 and P[i,1]>1.43])
f=LinearNDInterpolator(U[q],P[q]);lo=np.maximum(U[q].min(0)*2048-2,0).astype(int);hi=np.minimum(U[q].max(0)*2048+3,2048).astype(int);print(lo,hi)
X,Y=np.meshgrid(np.arange(lo[0],hi[0]),np.arange(lo[1],hi[1]));p=f((X+.5)/2048,(Y+.5)/2048);p=np.nan_to_num(p)
im=np.asarray(Image.open('tx_skinC.jpg').convert('RGB')).astype(float).copy()
im*=np.array([1.05,1.03,1.02])
sub=im[lo[1]:hi[1],lo[0]:hi[0]];ax=np.abs(p[...,0]);y=p[...,1]
e=np.exp(-(((ax-.031)/.021)**2+((y-1.524)/.016)**2)**1.5);r=np.exp(-(((ax-.043)/.017)**2+((y-1.492)/.015)**2))
e[p[...,2]<.05]=0;r[p[...,2]<.05]=0
sub*=1+e[...,None]*np.array([.17,.19,.21]);sub*=1+r[...,None]*np.array([-.01,.045,.035])
Image.fromarray(im.clip(0,250).astype(np.uint8)).save('skinC2.png')
e=np.asarray(Image.open('tx_eyeC.jpg').convert('RGB')).astype(float);s=(e.max(2)-e.min(2))/np.maximum(e.max(2),1);w=gaussian_filter(((s<.2)&(e.max(2)>38)).astype(float),3)
yy,xx=np.mgrid[:1024,:1024];w*=np.clip((np.hypot(xx-512,yy-532)-168)/12,0,1);t=np.array([186,180,175])*(.55+.45*np.clip(e.mean(2,keepdims=True)/140,0,1));Image.fromarray((e*(1-w[...,None])+t*w[...,None]).clip(0,255).astype(np.uint8)).save('eyeC2.png')
