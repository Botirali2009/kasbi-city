import json,numpy as np,sys
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter,map_coordinates
from skimage.measure import marching_cubes
np.random.seed(1)
d=json.load(open('src.json'));V=np.array(d['v']).reshape(-1,3,3);UV=np.array(d['uv']).reshape(-1,3,2);MT=np.array(d['mat']).reshape(-1,3)[:,0]
names=d['names'];NI={n:i for i,n in enumerate(names)};NJ=len(names)
SJ=np.array(d['j']).reshape(-1,4);SW=np.array(d['w']).reshape(-1,4)
Wsrc=np.zeros((len(SJ),NJ));np.add.at(Wsrc,(np.arange(len(SJ))[:,None],SJ),SW);Wsrc/=Wsrc.sum(1,keepdims=True)
body=MT==0
# ---- UV regions of the source body texture
c=UV.mean(1);u,v=c[:,0],c[:,1]
sleeve=body&(v>.5)&(v<.725)&((u<.36)|(u>.64)); skirt0=body&(v>.27)&(v<.505)&((u<.315)|(u>.70)); 
hands=body&(v>.72)&((u<.2)|(u>.8)); collar=body&(v<.22)&(u>.31)&(u<.69); torso=body&(u>.3)&(u<.71)&~collar&~sleeve
legs=body&~(sleeve|skirt0|hands|collar|torso)
print({k:int(x.sum()) for k,x in dict(sleeve=sleeve,skirt=skirt0,hands=hands,collar=collar,torso=torso,legs=legs).items()})
upper=torso|sleeve; TW=(torso|sleeve|skirt0)
# ---- signed distance of torso+sleeves+skirt on a grid (winding number for the sign)
st=.005;lo=np.array([-.32,.84,-.26]);hi=np.array([.32,1.52,.24]);N=((hi-lo)/st).astype(int)+1
ax=[lo[i]+st*np.arange(N[i]) for i in range(3)];G=np.stack(np.meshgrid(*ax,indexing='ij'),-1).reshape(-1,3)
T=V[TW];a,b,cc=T[:,0],T[:,1],T[:,2];ar=np.linalg.norm(np.cross(b-a,cc-a),axis=1)/2
k=np.random.choice(len(T),300000,p=ar/ar.sum());r=np.random.rand(300000,2);f=r.sum(1)>1;r[f]=1-r[f]
P=a[k]+(b-a)[k]*r[:,:1]+(cc-a)[k]*r[:,1:];tree=cKDTree(P)
D=tree.query(G,workers=4)[0]
def wind(Q):
    out=np.zeros(len(Q),np.float32)
    for s in range(0,len(Q),4000):
        q=Q[s:s+4000,None];A=(a-q).astype(np.float32);B=(b-q).astype(np.float32);C=(cc-q).astype(np.float32)
        la,lb,lc=[np.sqrt((x*x).sum(-1)) for x in(A,B,C)]
        num=(A*np.cross(B,C)).sum(-1);den=la*lb*lc+(A*B).sum(-1)*lc+(B*C).sum(-1)*la+(C*A).sum(-1)*lb
        out[s:s+4000]=np.arctan2(num,den).sum(-1)/(2*np.pi)
    return out
# sign on a coarse grid is enough away from the surface
C=G.reshape(*N,3)[::2,::2,::2];wc=wind(C.reshape(-1,3)).reshape(C.shape[:3]);print('wind',wc.min(),wc.max())
idx=np.stack(np.meshgrid(*[np.arange(n)/2 for n in N],indexing='ij'),0)
W=map_coordinates(wc,idx,order=1,mode='nearest');S=np.where(abs(W)>.5,-1,1)*D.reshape(N)
np.savez('sdf.npz',S=S,lo=lo,st=st)
np.savez('parts.npz',V=V,UV=UV,Wsrc=Wsrc,**dict(sleeve=sleeve,skirt=skirt0,hands=hands,collar=collar,torso=torso,legs=legs,MT=MT))
