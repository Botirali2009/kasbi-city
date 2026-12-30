# New hair for Dilnoza: arched locks that follow the flow of the old cap, soft face-framing strands, folds for the sweater
import json,numpy as np
from scipy.interpolate import RegularGridInterpolator
from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
G=json.load(open('hair2.json'));g=G['hair'];P=np.array(g['v']).reshape(-1,3);U=np.array(g['u']).reshape(-1,2);N=np.array(g['n']).reshape(-1,3);F=np.array(g['i']).reshape(-1,3);C0=np.array(g['c']).reshape(-1,4)
rng=np.random.default_rng(11);sm=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1));unit=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
key=np.unique(np.round(P*1e5).astype(int),axis=0,return_inverse=True)[1].ravel();f=key[F];r=np.r_[f[:,0],f[:,1]];c=np.r_[f[:,1],f[:,2]];k=key.max()+1
L=connected_components(coo_matrix((np.ones(len(r)),(r,c)),shape=(k,k)),directed=False)[1][key];n=np.bincount(L[F[:,0]],minlength=L.max()+1)
cap=np.where(L==np.where(n>=1000)[0][0])[0];us=np.unique(U[cap][:,0].round(4));vs=np.unique(U[cap][:,1].round(4));grid={}
for s in(-1,1):
    A=np.full((len(us),len(vs),3),np.nan)
    for i,u in enumerate(us):
        for j,v in enumerate(vs):
            q=cap[(abs(U[cap][:,0]-u)<2e-4)&(abs(U[cap][:,1]-v)<2e-4)]
            if len(q):A[i,j]=P[q[np.argmax(P[q][:,0]*s)]]
    assert not np.isnan(A).any();from scipy.ndimage import gaussian_filter1d as g1;B=g1(g1(A,1.6,axis=1,mode='nearest'),.7,axis=0,mode='nearest');B[:,0]=A[:,0];B[:,-1]=A[:,-1];grid[s]=B
u01=(us-us[0])/(us[-1]-us[0]);v01=(vs-vs[0])/(vs[-1]-vs[0]);print('grid',len(us),len(vs))
S={s:RegularGridInterpolator((u01,v01),grid[s],bounds_error=False,fill_value=None) for s in grid}
ctr=np.array([0,1.555,.02])
def at(s,a,v):
    a=np.asarray(a,float);v=np.asarray(v,float);q=lambda a,v:S[s](np.stack([np.clip(a,-.12,.97),np.clip(v,0,1)],-1));p=q(a,v);du=q(a+.02,v)-q(a-.02,v);dv=q(a,v+.015)-q(a,v-.015);m=unit(np.cross(du,dv));m*=np.sign((m*(p-ctr)).sum(-1,keepdims=True));return p,m
V,UV,NN,CC,T=[],[],[],[],[]
def ribbon(X,u0,uw,alpha,shade,v0=.98,v1=.02):
    n,m=X.shape[:2];b=sum(map(len,V));du=np.gradient(X,axis=1);dl=np.gradient(X,axis=0);nn=unit(np.cross(du,dl));nn*=np.sign((nn*(X-ctr)).sum(-1,keepdims=True)+1e-12)
    uv=np.zeros((n,m,2));uv[...,0]=u0+uw*np.linspace(0,1,m);uv[...,1]=np.linspace(v0,v1,n)[:,None]
    V.append(X.reshape(-1,3));NN.append(nn.reshape(-1,3));UV.append(uv.reshape(-1,2));CC.append(np.stack([shade]*3+[alpha],-1).reshape(-1,4))
    fl=(np.cross(X[1,0]-X[0,0],X[0,1]-X[0,0])*nn[n//2,m//2]).sum();mid=n//2;fl=(np.cross(X[mid+1,m//2]-X[mid,m//2],X[mid,m//2+1]-X[mid,m//2])*nn[mid,m//2]).sum()
    for i in range(n-1):
        for j in range(m-1):
            q=b+i*m+j;t=[[q,q+m,q+1],[q+1,q+m,q+m+1]];T.extend(t if fl>0 else [x[::-1] for x in t])
M=7;K=24;w=np.linspace(-1,1,M)
def lock(s,a0,wd,h,lift,t0=1.,t1=.03,wave=.012,tip=1.):
    t=np.linspace(0,1,K);v=t0+(t1-t0)*t;ph=rng.uniform(0,6.28);a=a0+wave*np.sin(ph+t*rng.uniform(4,7))+.062*np.exp(-t/.10)*(1-sm(a0,.0,.08))
    hw=wd*(.62+.38*np.sin(np.pi*np.clip(t*1.15,0,1)))*(1-(1-tip)*sm(t,.55,1))
    A=a[:,None]+hw[:,None]*w;Vv=np.repeat(v[:,None],M,1)+.004*w**2;p,m=at(s,A,Vv)
    root=sm(t,0,.10);end=1-sm(t,.86,1)
    o=-.0008+h*(1-w[None]**2)*root[:,None]*(.35+.65*end[:,None])+(lift*np.sin(np.pi*np.clip((1-v)/.62,0,1))**1.0*root)[:,None]
    fr=1-sm(a0,.25,.6);o=o+.0012+(.0058*fr*np.exp(-t/.24)+.0034*fr*np.exp(-(t-.5)**2/.035))[:,None]
    X=p+m*o[...,None];X[...,0]-=s*(.0062*np.exp(-(t/.07)**1.5))[:,None];X[...,0]=np.where(X[...,0]*s<-.0004,-s*.0004,X[...,0])
    al=(1-sm(abs(w),.80,1.)*.5)[None]*np.ones((K,1))*(1-(1-end)[:,None]*(1 if tip<1 else .25))
    st=(rng.uniform(.84,1.)*(.86+.14*(1-w[None]**2)))*(.78+.22*root[:,None]);ribbon(X,rng.uniform(.012,.20),.09,al,np.broadcast_to(st,al.shape))
for s in(-1,1):
    for a0 in np.linspace(-.02,.93,19):lock(s,a0+rng.uniform(-.012,.012),rng.uniform(.042,.062),rng.uniform(.0012,.0024),.0050*(1-.5*a0),wave=.018)
    for a0 in np.linspace(.0,.9,26):lock(s,a0+rng.uniform(-.025,.025),rng.uniform(.009,.022),rng.uniform(.0010,.0024),rng.uniform(.0062,.0085)*(1-.5*a0),t1=rng.uniform(.05,.45),wave=.032,tip=.2)
for s in(-1,1):
    # baby hair: short soft strands over the edge of the hairline
    for v0 in np.linspace(.42,.985,46):
        n_=6;t=np.linspace(0,1,n_);ln=rng.uniform(.5,1.);v=v0+rng.uniform(-.006,.006)-.055*ln*t;a=.035-(.075*ln*rng.uniform(.75,1.1))*np.sin(t*1.5)
        ww=np.linspace(-1,1,3);hv=.011*(1-.7*t);p,m=at(s,np.repeat(a[:,None],3,1),v[:,None]+hv[:,None]*ww);X=p+m*(.0062-.0030*t)[:,None,None]
        al=np.array([.0,1.,.0])[None]*(1-sm(t,.15,1))[:,None]*rng.uniform(.55,.95);ribbon(X,rng.uniform(.5,.62),.05,al,np.full(al.shape,.9))
# the parting: thin, with fine roots crossing it so it does not read as a bare line
part=np.where(L==np.where(n==72)[0][0])[0];P[part,0]*=1.6;d_=P[part]-ctr;P[part]+=unit(d_)*(.0030*sm(P[part][:,2],.02,.09))[:,None]
for v_ in np.linspace(-.02,.62,64):
    s=rng.choice([-1,1]);n_=6;t=np.linspace(0,1,n_);a=v_+rng.uniform(-.012,.012)+rng.uniform(-.02,.03)*t
    ww=np.linspace(-1,1,3);p,m=at(s,a[:,None]+.012*ww,np.repeat((1-.16*t)[:,None],3,1));fr=1-sm(v_,.25,.6)
    X=p+m*(.0022+.0062*fr*np.exp(-t*.16/.23))[:,None,None];X[...,0]-=s*(.0034*(1-t)**2)[:,None]
    al=np.array([.15,1.,.15])[None]*(sm(t,-.35,.35)*(1-sm(t,.55,1)))[:,None];ribbon(X,rng.uniform(.02,.2),.05,al,np.full(al.shape,.92))
def curve(pts,t):
    from scipy.interpolate import CubicSpline
    pts=np.array(pts,float);d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))];return CubicSpline(d/d[-1],pts)(t)
def strand(pts,wd,seed):
    n=20;m=5;t=np.linspace(0,1,n);c=curve(pts,t);tan=unit(np.gradient(c,axis=0));out=unit((c-ctr)*[1,0,1]);side=unit(np.cross(tan,out));ww=np.linspace(-1,1,m);hw=wd*(1-sm(t,.35,1)*.85)
    X=c[:,None]+side[:,None]*(hw[:,None]*ww)[...,None]+out[:,None]*(.0016*(1-ww**2))[None,:,None]
    al=(1-sm(abs(ww),.45,1))[None]*(sm(t,0,.12)*(1-sm(t,.7,1)))[:,None];ribbon(X,.50+.03*seed,.05,al,np.full(al.shape,.85))
for s in(-1,1):
    j=0 if s<0 else .002
    strand([(s*.050,1.602,.106),(s*.0715,1.578,.094),(s*.0835,1.542,.081),(s*.0845,1.500,.074),(s*.0765,1.458+j,.081),(s*.069,1.432+j,.090)],.0055,1)
    strand([(s*.057,1.590,.099),(s*.0765,1.566,.085),(s*.0862,1.532,.070),(s*.0858,1.494,.064),(s*.080,1.466-j,.066)],.0038,3)
    strand([(s*.040,1.607,.112),(s*.066,1.585,.101),(s*.0815,1.553,.088),(s*.0825,1.520,.084),(s*.079,1.496,.088)],.0022,5)
# keep the cap (a little darker, it is the shade between the locks) and the hairline fringe; drop the flat strips and the old wisps
drop=np.isin(L,np.where((n==160)|((n==48)))[0]);keepF=F[~drop[F[:,0]]];C0[cap,:3]*=.86
b=len(P);V=np.r_[P,np.concatenate(V)];UV=np.r_[U,np.concatenate(UV)];NN=np.r_[N,np.concatenate(NN)];CC=np.r_[C0,np.concatenate(CC)];T=np.r_[keepF,np.array(T)+b]
# no pointed tooth where the parting meets the forehead
q=(V[:,2]>.1)&(V[:,1]>1.570)&(V[:,1]<1.598);wx=1-sm(abs(V[:,0]),.004,.013);dy=np.where(q,(1.598-V[:,1])*.52*wx,0);V[:,1]+=dy;V[:,2]-=dy*.25
use=np.unique(T);mp=np.full(len(V),-1);mp[use]=np.arange(len(use));print('hair tris',len(T))
out={'hair':dict(v=V[use].ravel().tolist(),u=UV[use].ravel().tolist(),n=NN[use].ravel().tolist(),c=np.round(CC[use].clip(0,1)*255).astype(int).ravel().tolist(),i=mp[T].ravel().tolist())}
# sweater: soft folds, shallow, none near the scarf; the seams stay closed because the offset depends on position only
g=G['sweater'];P=np.array(g['v']).reshape(-1,3);N=unit(np.array(g['n']).reshape(-1,3));F=np.array(g['i']).reshape(-1,3);key=np.unique(np.round(P*1e5).astype(int),axis=0,return_inverse=True)[1].ravel()
Ns=np.zeros((key.max()+1,3));np.add.at(Ns,key,N);Ns=unit(Ns)[key];x,y,z=P.T;ax=abs(x)
arm=sm(ax,.13,.17)*sm(-y,-1.32,-1.26)*(ax>.13);d=np.array([.72,-.694]);t=(ax-.14)*d[0]+(y-1.284)*d[1];th=np.arctan2(z-.02,(ax-.14)*.694+(y-1.284)*.72)
fa=.0034*np.sin(t*95+1.5*np.sin(th+x*3)+2.*(x>0))*(np.exp(-((t-.235)/.075)**2)+.8*np.exp(-((t-.42)/.06)**2)+.35)
fb=.0036*np.sin(y*62+ax*38*np.sign(z+.001)+1.6*np.sin(x*27)+(z>0)*1.1)*(sm(-y,-1.16,-1.0)*.9+.25)+.0030*np.sin((y-1.27)*50+ax*75)*np.exp(-((ax-.125)/.045)**2-((y-1.2)/.06)**2)
hem=sm(y,.965,.995);o=(fa*arm+fb*(1-arm)*hem)*sm(-y,-1.33,-1.28);o*=1-.6*sm(t,.47,.5)*arm
Q=P+Ns*o[:,None];fn=np.cross(Q[F[:,1]]-Q[F[:,0]],Q[F[:,2]]-Q[F[:,0]]);A=np.zeros((key.max()+1,3))
for j in range(3):np.add.at(A,key[F[:,j]],fn)
B=np.zeros_like(A);fo=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]])
for j in range(3):np.add.at(B,key[F[:,j]],fo)
nn=unit(N+(unit(A)-unit(B))[key]*1.5);sh=np.clip(.93+o*26,.80,1.);out['sweater']=dict(v=Q.ravel().tolist(),n=nn.ravel().tolist(),c=np.round(np.c_[sh,sh,sh,np.ones(len(sh))]*255).astype(int).ravel().tolist())
json.dump(out,open('hair_new.json','w'))
