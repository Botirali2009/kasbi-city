import json,numpy as np,trimesh
from scipy.spatial import cKDTree
g=json.load(open('geo0.json'));P=np.array(g['face']['v']).reshape(-1,3);F=np.array(g['face']['i']).reshape(-1,3);m=trimesh.Trimesh(P,F,process=False)
q=np.where((abs(P[:,0])<.030)&(P[:,1]>1.440)&(P[:,1]<1.480)&(P[:,2]>.03))[0]
near=F[(P[F][:,:,2].max(1)>.02)&(P[F][:,:,1].min(1)<1.5)&(P[F][:,:,1].max(1)>1.42)&(abs(P[F][:,:,0]).min(1)<.05)];A,B,C=(P[near[:,k]] for k in range(3))
def hit(o,d):
    e1=B-A;e2=C-A;h=np.cross(d,e2);a=(e1*h).sum(1);ok=abs(a)>1e-14;f=np.where(ok,1/np.where(ok,a,1),0);s=o-A;u=f*(s*h).sum(1);qv=np.cross(s,e1);v=f*(qv@d);t=f*(e2*qv).sum(1);return (ok&(u>=0)&(v>=0)&(u+v<=1)&(t>3e-4)).any()
hid=np.ones(len(q),bool)
for d in([0,0,1],[.5,0,1],[-.5,0,1],[0,.25,1],[0,-.25,1]):
    d=np.array(d,float);d/=np.linalg.norm(d);hid&=np.array([hit(p,d) for p in P[q]])
corner=(abs(P[q][:,0])>.011)&(abs(P[q][:,0])<.0265)&(P[q][:,1]>1.457)&(P[q][:,1]<1.476)
anyh=np.zeros(len(q),bool)
for d in([0,0,1],[0,.35,1],[0,-.35,1]):
    d=np.array(d,float);d/=np.linalg.norm(d);anyh|=np.array([k and hit(p,d) for p,k in zip(P[q],corner)])
hid|=anyh
inner=q[hid];print('inner',len(inner),P[inner].min(0),P[inner].max(0))
from PIL import Image
im=np.asarray(Image.open('tx_skinC.jpg').convert('RGB')).astype(float);uv=np.array(json.load(open('faceuv.json'))).reshape(-1,2);c=im[np.clip((uv[:,1]%1*2048).astype(int),0,2047),np.clip((uv[:,0]%1*2048).astype(int),0,2047)]
vis=np.setdiff1d(q,inner);lipv=vis[(P[vis][:,1]>1.452)&(P[vis][:,1]<1.474)&(P[vis][:,2]>.1)];red=c[lipv][:,1]/c[lipv][:,0]+c[lipv].sum(1)/2500;b=lipv[red.argmin()];print('lip',P[b],c[b],uv[b])
isl=(c[:,1]/c[:,0])<.52;inner=np.array([i for i in inner if not isl[i]]);print('to colour',len(inner))
# hairline: how far each fringe vertex is from the shell of the hair
H=np.array(g['hair']['v']).reshape(-1,3);T=np.array(g['hair']['i']).reshape(-1,3)
from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
key=np.unique(np.round(H*1e5).astype(int),axis=0,return_inverse=True)[1].ravel();f=key[T];r=np.r_[f[:,0],f[:,1]];c=np.r_[f[:,1],f[:,2]];k=key.max()+1
L=connected_components(coo_matrix((np.ones(len(r)),(r,c)),shape=(k,k)),directed=False)[1][key];n=np.bincount(L[T[:,0]],minlength=L.max()+1)
big=np.isin(L,np.where(n>=160)[0]);D=cKDTree(H[big]).query(H)[0];a=np.ones(len(H));cnt=0
for q in np.where(n<=40)[0]:
    s=L==q
    if s.sum()==0 or H[s][:,2].max()<.0 or np.ptp(H[s],axis=0).max()>.05:continue
    d=D[s];lo,hi=d.min(),d.max()
    if hi<.002:continue
    t=np.clip((d-lo)/(hi-lo),0,1);a[s]=(1-t)**1.3;cnt+=1
print('fringe',cnt,[ (int(x),(n==x).sum()) for x in np.unique(n)])
json.dump({'inner':inner.tolist(),'uv':uv[b].tolist(),'a':a.round(4).tolist()},open('mouth.json','w'))
