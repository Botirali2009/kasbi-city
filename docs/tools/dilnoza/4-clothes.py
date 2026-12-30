import json,numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter,map_coordinates
from skimage.measure import marching_cubes
import trimesh,bpy,bmesh
z=np.load('sdf.npz');S,lo,st=z['S'],z['lo'],float(z['st']);p=dict(np.load('parts.npz'));V,UV,WS=p['V'],p['UV'],p['Wsrc']
d=json.load(open('src.json'));NI={n:i for i,n in enumerate(d['names'])};NJ=len(NI);J={k:np.array(x) for k,x in d['joints'].items()}
sm=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
lerp=lambda t,xs,ys:np.interp(t,xs,ys)
N=S.shape;ax=[lo[i]+st*np.arange(N[i]) for i in range(3)];X,Y,Z=np.meshgrid(*ax,indexing='ij')
def smin(a,b,k):h=np.clip(.5+.5*(b-a)/k,0,1);return b*(1-h)+a*h-k*h*(1-h)
def smax(a,b,k):return -smin(-a,-b,k)
parts={}
def add(name,mat,v,f,uv,w):
    w=w/w.sum(1,keepdims=True);parts[name]=dict(mat=mat,v=np.asarray(v),f=np.asarray(f),uv=np.asarray(uv),w=w)
# ---------- source pieces: welded, original texture
def source(name,mask,mat):
    v=V[mask].reshape(-1,3);uv=UV[mask].reshape(-1,2);w=WS.reshape(-1,3,NJ)[mask].reshape(-1,NJ)
    key=np.round(np.c_[v*1e5,uv*1e4]).astype(int);_,i,inv=np.unique(key,axis=0,return_index=True,return_inverse=True)
    add(name,mat,v[i],inv.reshape(-1,3),uv[i],w[i])
# weights for new cloth: average of the nearest source points
tm=p['torso']|p['skirt']
tv=V[tm].reshape(-1,3);tw=WS.reshape(-1,3,NJ)[tm].reshape(-1,NJ)
u_,ui=np.unique(np.round(tv*1e4),axis=0,return_index=True);tv,tw=tv[ui],tw[ui];wt=cKDTree(tv)
def near(v,k=14):
    dd,i=wt.query(v,k);q=1/(dd+.012)**2;return (tw[i]*q[...,None]).sum(1)/q.sum(1)[:,None]
def tuck(v):
    s_=sdfat(VU,v);n=grad(VU,v);y=v[:,1];x=np.abs(v[:,0]);m=sm(-x,-.205,-.165)*sm(-y,-1.275,-1.24);return v-n*(np.clip(s_+.008,0,.05)*m)[:,None]
def sdfat(F,v):return map_coordinates(F,((np.asarray(v)-lo)/st).T,order=1,mode='nearest')
def grad(F,v,e=.004):
    v=np.asarray(v);g=np.stack([sdfat(F,v+np.eye(3)[i]*e)-sdfat(F,v-np.eye(3)[i]*e) for i in range(3)],1);return g/(np.linalg.norm(g,axis=1,keepdims=True)+1e-9)
# ---------- vest volume: smoothed torso joined with a straight, loose column
ys=[.86,.93,1.0,1.08,1.16,1.24,1.31,1.38];hx=lerp(Y,ys,[.188,.181,.168,.158,.156,.160,.148,.12])
zf=lerp(Y,ys,[.122,.120,.116,.113,.111,.106,.082,.04]);zb=lerp(Y,ys,[-.166,-.160,-.148,-.142,-.146,-.150,-.148,-.13])
zc=(zf+zb)/2;hz=(zf-zb)/2;e=2.5;q=(np.abs(X/hx)**e+np.abs((Z-zc)/hz)**e)**(1/e);col=(q-1)*np.minimum(hx,hz);col=smax(col,Y-1.34,.05)
body=gaussian_filter(S,2.4)-.009
U=smin(body,col,.02);U=gaussian_filter(U,1.6);np.save('U.npy',U)
def clip(v,f,fn):
    """keep the side where fn(v)>0, cutting triangles exactly on the line"""
    s=fn(v);v=list(map(np.array,v));out=[];cache={}
    def cut(a,b):
        k=(min(a,b),max(a,b))
        if k not in cache:
            t=s[a]/(s[a]-s[b]);v.append(v[a]+(v[b]-v[a])*t);cache[k]=len(v)-1
        return cache[k]
    for t in f:
        o=[s[i]>0 for i in t]
        if all(o):out.append(t);continue
        if not any(o):continue
        poly=[]
        for i in range(3):
            a,b=t[i],t[(i+1)%3]
            if o[i]:poly.append(a)
            if o[i]!=o[(i+1)%3]:poly.append(cut(a,b))
        for i in range(1,len(poly)-1):out.append([poly[0],poly[i],poly[i+1]])
    v=np.array(v);f=np.array(out);used,inv=np.unique(f,return_inverse=True);return v[used],inv.reshape(-1,3)
def biggest(v,f):
    m=trimesh.Trimesh(v,f,process=True,merge_tex=True);m.merge_vertices();c=m.split(only_watertight=False);m=max(c,key=lambda x:len(x.faces));return np.array(m.vertices),np.array(m.faces)
def blender(v,f,ops):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    me=bpy.data.meshes.new('m');me.from_pydata([tuple(x) for x in v],[],[tuple(map(int,x)) for x in f]);o=bpy.data.objects.new('m',me);bpy.context.collection.objects.link(o)
    for t,kw in ops:
        m=o.modifiers.new(t,t)
        for k,x in kw.items():setattr(m,k,x)
    m=o.modifiers.new('t','TRIANGULATE');ev=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    vv=np.array([x.co[:] for x in ev.vertices]);ff=np.array([x.vertices[:] for x in ev.polygons]);return vv,ff
VU=gaussian_filter(smax(U,np.abs(X)-lerp(Y,[1.08,1.19,1.30],[.24,.165,.158]),.012),.8)
v,f,_,_=marching_cubes(VU,0,spacing=(st,)*3);v=v+lo
if trimesh.Trimesh(v,f,process=False).volume<0:f=f[:,::-1]
hem=lambda q:q[:,1]-(.905-.012*sm(q[:,2],.03,.12)*(1-np.clip(np.abs(q[:,0])/.12,0,1)))
def arm(q):
    a=.150-np.abs(q[:,0]);b=1.262-q[:,1];k=.045;h=np.clip(.5+.5*(a-b)/k,0,1);return b*(1-h)+a*h+k*h*(1-h)
def neck(q):
    back=np.where(q[:,2]<-.03,1.0,0.0)
    v_=np.abs(q[:,0])-np.clip((q[:,1]-1.222)*.60,-.2,.092)
    r=np.maximum(np.hypot(q[:,0],(q[:,2]+.075)*.95)-.090,1.375-q[:,1])
    t=sm(q[:,2],-.075,-.02);return r*(1-t)+v_*t
box=(np.abs(v[:,0])<.21)&(v[:,1]>.88);v,f=clip(v,f,lambda q:np.minimum(.21-np.abs(q[:,0]),q[:,1]-.885))
v,f=blender(v,f,[('SMOOTH',dict(factor=.5,iterations=8)),('DECIMATE',dict(ratio=.075))])
v,f=clip(v,f,hem);v,f=clip(v,f,arm);v,f=clip(v,f,neck);v,f=biggest(v,f)
def even_armhole(v,f,it=35):
    e=np.sort(np.vstack([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),1);u,c=np.unique(e,axis=0,return_counts=True);b=u[c==1];nb={}
    for a,q in b:nb.setdefault(a,[]).append(q);nb.setdefault(q,[]).append(a)
    k=[i for i in nb if len(nb[i])==2 and abs(v[i,0])>.10 and 1.19<v[i,1]<1.30];A=np.array([nb[i] for i in k]);v=v.copy();rim=np.array(k)
    adj={}
    for a,q in u:adj.setdefault(a,[]).append(q);adj.setdefault(q,[]).append(a)
    near_=[i for i in set(x for i in k for x in adj[i])-set(nb)]
    for _ in range(it):
        # move the rim towards evenly spaced points, then let the row beside it follow
        d0=np.linalg.norm(v[A[:,0]]-v[rim],axis=1);d1=np.linalg.norm(v[A[:,1]]-v[rim],axis=1);w=(d1/(d0+d1+1e-9))[:,None]
        t=v[A[:,0]]*w+v[A[:,1]]*(1-w);v[rim]+=(t-v[rim])*.6
        m=np.array([v[adj[i]].mean(0) for i in near_]);v[near_]+=(m-v[near_])*.3
    return v,f
v,f=even_armhole(v,f)
v,f=blender(v,f,[('SOLIDIFY',dict(thickness=.005,offset=-1,use_rim=True))])
def cyl_uv(v,s=.12):
    a=np.arctan2(v[:,0],v[:,2]+.02);return np.c_[a*.17/s,-v[:,1]/s]
add('vest','wool',v,f,cyl_uv(v),near(v))
def front(x,y,F=U,off=0.):
    """z of the front of the vest at (x,y)"""
    zz=np.linspace(.2,-.1,240);q=np.stack([np.full(240,x),np.full(240,y),zz],1);s=sdfat(F,q)-off;i=np.argmax(s<=0);return zz[i]
# buttons and placket
def merge(ms):
    v=[];f=[];n=0
    for a,b in ms:v.append(a);f.append(np.asarray(b)+n);n+=len(a)
    return np.vstack(v),np.vstack(f)
bt=[]
for y in(1.145,1.075,1.005,.935):
    m=trimesh.creation.cylinder(.0062,.003,sections=18);q=np.array([0.,y,front(0,y)+.0015]);bt.append((m.vertices+q,m.faces))
v,f=merge(bt);add('buttons','button',v,f,np.zeros((len(v),2)),near(v))
def grid(nu,nv,fn,closed=False):
    g=np.array([[fn(i/nu,j/nv) for i in range(nu+1)] for j in range(nv+1)]);f=[]
    for j in range(nv):
        for i in range(nu):
            a=j*(nu+1)+i;f+=[[a,a+1,a+nu+2],[a,a+nu+2,a+nu+1]]
    uv=np.array([[i/nu,j/nv] for j in range(nv+1) for i in range(nu+1)]);return g.reshape(-1,3),np.array(f),uv
v,f,uv=grid(2,30,lambda a,b:[.011+(a-.5)*.0035,.9+.265*b,front(.011,.9+.265*b)+(.0016 if a==.5 else -.001)]);add('placket','wool',v,f,uv*[.03,2.2],near(v))
# ---------- pleated skirt
PL=28;PP=7
rings=[.975,.94,.90,.85,.79,.72,.65,.58,.51,.45,.40,.365,.355]
RX=lambda y:lerp(y,[.355,.5,.7,.86,.94,.98],[.222,.211,.199,.188,.179,.166]);RF=lambda y:lerp(y,[.355,.5,.7,.86,.94,.98],[.168,.156,.138,.124,.114,.106]);RB=lambda y:lerp(y,[.355,.5,.7,.86,.94,.98],[.212,.196,.180,.168,.158,.146])
sv=[];suv=[]
for y in rings:
    t=(.975-y)/.62;amp=.0025+.0125*t**.8;ov=.25+.25*t
    for i in range(PL*PP+1):
        n,k=divmod(i,PP);k/=PP
        # knife pleat: a broad face rising outwards, then a quick fold back under the next one
        if k<.8:ang=n+k/.8*(1+ov*.35);rad=(k/.8)**.7
        else:ang=n+1+ov*.35*(1-(k-.8)/.2);rad=1-(k-.8)/.2
        a=ang/PL*2*np.pi;s,cz=np.sin(a),np.cos(a);e=2.25
        rz=RF(y) if cz>0 else RB(y);r=1/((abs(s)/RX(y))**e+(abs(cz)/rz)**e)**(1/e)
        wave=.006*t*np.sin(a*5+.7)+.004*t*np.sin(a*8+2)
        sv.append([s*(r+rad*amp+wave),y+(.004*np.sin(a*3)*t),cz*(r+rad*amp+wave)-.022*0]);suv.append([ang/PL*9,-y/.12])
W=PL*PP+1;sf=[]
for j in range(len(rings)-1):
    for i in range(PL*PP):a=j*W+i;sf+=[[a,a+W+1,a+1],[a,a+W,a+W+1]]
sv=np.array(sv);y=sv[:,1];w=np.zeros((len(sv),NJ))
def legw(v,calf=.55):
    y=v[:,1];t=sm(-y,-.93,-.55)*.88;s=sm(v[:,0],-.13,.13);k=sm(-y,-.56,-.36)*calf*sm(-v[:,2],-.06,.10);w=np.zeros((len(v),NJ));w[:,NI['Bip01_Pelvis']]=1-t
    for n,q in(('L',s),('R',1-s)):w[:,NI[f'Bip01_{n}_Thigh']]=t*q*(1-k);w[:,NI[f'Bip01_{n}_Calf']]=t*q*k
    return w
add('skirt','wool',sv,sf,suv,legw(sv))
# ---------- legs in dark tights, feet, shoes
def loft(cs,n=20,cap=False):
    v=[];
    for(c,rx,rz,e)in cs:
        for i in range(n):
            a=i/n*2*np.pi;s,co=np.sin(a),np.cos(a);r=1/((abs(s)/rx)**e+(abs(co)/rz)**e)**(1/e);v.append([c[0]+s*r,c[1],c[2]+co*r])
    f=[]
    for j in range(len(cs)-1):
        for i in range(n):a=j*n+i;b=j*n+(i+1)%n;f+=[[a,b,b+n],[a,b+n,a+n]]
    return np.array(v),np.array(f)
TL={'tights':[],'shoe':[],'sole':[]};
for sd,nm in((1,'L'),(-1,'R')):
    ly=[.66,.58,.50,.44,.38,.32,.26,.20,.15,.115,.085];cx=lerp(ly,[.09,.3,.5,.66],[.118,.111,.104,.098]);cz=lerp(ly,[.09,.15,.3,.38,.5,.66],[-.066,-.066,-.062,-.053,-.034,-.022]);rx=lerp(ly,[.09,.115,.15,.2,.26,.32,.38,.44,.5,.58,.66],[.031,.030,.032,.038,.046,.052,.0535,.051,.052,.060,.070]);rz=lerp(ly,[.09,.115,.15,.2,.26,.32,.38,.44,.5,.58,.66],[.040,.036,.036,.042,.050,.057,.058,.054,.055,.064,.074])
    v,f=loft([(np.array([x,y,q]),a,b,2.05) for x,y,q,a,b in zip(cx,ly,cz,rx,rz)],22);f=f[:,::-1]
    w=np.zeros((len(v),NJ));k=sm(-v[:,1],-.56,-.44);a=sm(-v[:,1],-.145,-.085);w[:,NI[f'Bip01_{nm}_Thigh']]=1-k;w[:,NI[f'Bip01_{nm}_Calf']]=k*(1-a);w[:,NI[f'Bip01_{nm}_Foot']]=k*a
    TL['tights'].append((v,f,w))
    # foot along its own axis
    ank=np.array([.118,0,-.066]);dr=np.array([np.sin(.2),0,np.cos(.2)]);sdv=np.array([np.cos(.2),0,-np.sin(.2)])
    ds=[-.058,-.055,-.045,-.03,-.01,.015,.04,.065,.09,.115,.14,.16,.175,.186,.192]
    hw=lerp(ds,[-.058,-.055,-.045,-.03,0,.04,.09,.12,.145,.165,.18,.188,.192],[.010,.017,.025,.030,.032,.032,.038,.041,.0395,.034,.027,.020,.011])
    top=lerp(ds,[-.058,-.05,-.03,0,.03,.065,.09,.12,.15,.175,.192],[.060,.085,.108,.112,.098,.078,.066,.054,.046,.038,.028])
    bot=lerp(ds,[-.058,-.03,0,.05,.09,.12,.16,.192],[.032,.027,.027,.025,.017,.013,.014,.019])
    def foot(off,n=24):
        vv=[]
        for D_,h,t,b in zip(ds,hw,top,bot):
            D2=D_*(1+off/.12);h=h+off;t=t+off
            for i in range(n):
                a=i/n*2*np.pi;s,co=np.sin(a),np.cos(a);m=(t+b)/2;hh=(t-b)/2;e=2.0 if co>0 else 3.4
                # widest low down, narrow on top
                yy=np.sign(co)*abs(co)**(2/e)*hh;ww=np.sign(s)*abs(s)**(2/e)*h*(1-.30*np.clip(yy/hh,0,1)*(D_<.11));q=ank+dr*D2+sdv*ww;q[1]=m+yy;vv.append(q)
        ff=[]
        for j in range(len(ds)-1):
            for i in range(n):a=j*n+i;b=j*n+(i+1)%n;ff+=[[a,b,b+n],[a,b+n,a+n]]
        for j,fl in((0,0),(len(ds)-1,1)):
            for i in range(1,n-1):t=[j*n,j*n+i,j*n+i+1];ff.append(t[::-1] if not fl else t)
        return np.array(vv),np.array(ff)
    along=lambda q:(q-ank)@dr
    def fw(v):
        D_=along(v);t=sm(D_,.085,.135);w=np.zeros((len(v),NJ));w[:,NI[f'Bip01_{nm}_Foot']]=1-t;w[:,NI[f'Bip01_{nm}_Toe0']]=t;return w
    v,f=foot(0);v[:,1]=np.minimum(v[:,1],.105);TL['tights'].append((v,f,fw(v)))
    v,f=foot(.004)
    tl=lambda q:lerp(along(q),[-.065,-.045,-.01,.03,.06,.078,.09,.10],[.070,.066,.055,.050,.053,.062,.085,.2])-q[:,1]
    v,f=clip(v,f,tl);v,f=blender(v,f,[('SOLIDIFY',dict(thickness=.0028,offset=1,use_rim=True))]);TL['shoe'].append((v,f,fw(v)))
    # sole and low heel
    out=[];m=48
    for i in range(m):
        a=i/m*2*np.pi;D_=.067+.129*-np.cos(a);h=np.interp(D_,ds,hw)+.006;h=max(h,.004) if 0<i%(m//2) else .0;out.append((D_*1.0,(1 if np.sin(a)>0 else -1)*h))
    out=np.array(out);vv=[]
    base=lerp(out[:,0],[-.06,.01,.03,.08,.12,.17,.2],[0,0,.016,.010,0,.001,.007]);tp=lerp(out[:,0],[-.06,0,.05,.09,.12,.16,.2],[.033,.029,.027,.019,.016,.017,.023])
    for hh in(tp,base):
        for(D_,h),yy in zip(out,hh):q=ank+dr*D_+sdv*h;q[1]=yy;vv.append(q)
    vv=np.array(vv);ff=[]
    for i in range(m):b=(i+1)%m;ff+=[[i,b,b+m],[i,b+m,i+m]]
    for i in range(1,m//2):
        a0,a1,b0,b1=i,i+1,m-i,m-i-1
        for o_,fl in((0,0),(m,1)):
            for t in([a0,a1,b1],[a0,b1,b0]):
                t=[x%m+o_ for x in t]
                if len(set(t))==3:ff.append(t if fl else t[::-1])
    v,f=np.array(vv),np.array(ff);TL['sole'].append((v,f,fw(v)))
    if sd<0:
        for kk in TL:
            for i in(range(2,4) if kk=='tights' else range(1,2)):
                v,f,w=TL[kk][i];v=v*[-1,1,1];TL[kk][i]=(v,f[:,::-1],w)
for kk,l in TL.items():
    v,f=merge([(a,b) for a,b,_ in l]);add(kk,{'tights':'tights','shoe':'leather','sole':'sole'}[kk],v,f,np.c_[np.arctan2(v[:,0],v[:,2]),v[:,1]]*8,np.vstack([c for*_,c in l]))
# ---------- blouse: sleeves and neck of the original; torso only where the vest does not hide it
cen=V.mean(1);source('blouse',p['sleeve']|(p['torso']&(np.abs(cen[:,0])>.122)&(cen[:,1]>1.255)),'blouse')
F=gaussian_filter(S,1.2)
v,f,_,_=marching_cubes(F+.0005,0,spacing=(st,)*3);v=v+lo
if trimesh.Trimesh(v,f,process=False).volume<0:f=f[:,::-1]
v,f=clip(v,f,lambda q:np.minimum(np.minimum(.178-np.abs(q[:,0]),q[:,1]-1.14),np.maximum(np.hypot(q[:,0],(q[:,2]+.07)*.95)-.058,1.36-q[:,1])))
v,f=biggest(v,f);v,f=blender(v,f,[('DECIMATE',dict(ratio=.10))]);v=v-grad(F,v)*(.004*sm(np.abs(v[:,0]),.11,.14))[:,None];add('shirt','cotton',v,f,v[:,[0,1]]*4,near(v))
FU=np.minimum(U,F)
def drop(x,zz,off=0.):
    yy=np.linspace(1.50,1.10,320);q=np.stack([np.full(320,x),yy,np.full(320,zz)],1);k=np.argmax(sdfat(FU,q)-off<=0);return yy[k]
# flat round collar lying on the vest
cv=[]
for sgn in(1,-1):
    def col(u,t,sgn=sgn):
        ph=np.radians(9+171*u);ri=.066+.004*np.cos(ph);wd=.046+.013*np.exp(-((u-.12)/.16)**2);wd*=np.sqrt(np.clip(1-((.07-u)/.07)**2,0.02,1)) if u<.07 else 1
        rr=ri+wd*t;x=sgn*rr*np.sin(ph)*1.02;zz=-.070+rr*np.cos(ph)*1.05
        return [x,drop(x,zz,.0065)+.004*(1-t)**2+.0015,zz]
    v,f,uv=grid(44,8,col);f=f if sgn<0 else f[:,::-1];v,f=blender(v,f,[('SMOOTH',dict(factor=.5,iterations=2)),('SOLIDIFY',dict(thickness=.003,offset=0,use_rim=True))]);cv.append((v,f))
v,f=merge(cv);add('collar','cotton',v,f,v[:,[0,2]]*4,near(v,24))
source('hands',p['hands']&(cen[:,1]>.6),'skin')
source('refhead',p['MT']==1,'head');source('refhair',p['MT']==2,'hair')
# ---------- scarf: two bands from under the collar to the knot, and two tails
def ff(x,y,o):return front(x,y,FU,o)
KN=np.array([0,1.262,0]);KN[2]=ff(0,1.262,.012)
sc=[]
from scipy.interpolate import CubicSpline
FS=gaussian_filter(FU,2.)
for s in(1,-1):
    pts=np.array([[0,1.462,-.143],[.050*s,1.458,-.122],[.082*s,1.445,-.070],[.076*s,1.418,-.010],[.048*s,1.355,.040],[.020*s,1.295,.080],[.003*s,1.262,KN[2]-.004]])
    cs=CubicSpline(np.linspace(0,1,len(pts)),pts)
    def band(u,t):
        c=cs(t);tg=cs(t,1);tg/=np.linalg.norm(tg);ctr=np.array([0,c[1]-.03,-.075]);n=c-ctr;n[1]=max(n[1],.03);n-=tg*(n@tg);n/=np.linalg.norm(n);b=np.cross(n,tg)
        wd=np.interp(t,[0,.5,.8,1],[.027,.029,.024,.011]);a=(u*2-1);h=np.sqrt(max(0,1-a*a))
        q=c+b*a*wd+n*(.013*h+.0030*np.cos(a*8+t*3)*h);k=sdfat(FU,q[None])[0]
        if k<.007:q=q+grad(FS,q[None])[0]*(.007-k)
        return q
    v,f,uv=grid(16,40,band);sc.append((v,f if s>0 else f[:,::-1],uv))
    def tail(u,t,s=s):
        L=.20 if s>0 else .175;wd=.011+.016*sm(t,0,.7);cxx=s*(.008+.036*t);x=cxx+(u-.5)*2*wd;yy=1.250-(L+.022*(u-.5)*s)*t
        fold=(.0045*np.cos((u-.5)*np.pi*3.2+s)+.003*np.sin((u-.5)*9+t*4))*(1-.4*t);return [x,yy,front(x,max(yy,.95),U,.006+(.004 if s>0 else 0))+.003+fold]
    v,f,uv=grid(12,24,tail);sc.append((v,f,uv+[0,1]))
def knot(u,t):
    a=u*2*np.pi;b=(t-.5)*np.pi;r=np.array([.0205+.003*np.sin(a*3),.0185,.0125]);n=np.array([np.sin(a)*np.cos(b),np.sin(b),np.cos(a)*np.cos(b)]);n=np.sign(n)*np.abs(n)**.85;r=r*(1+.05*np.sin(n[1]*9+n[0]*3));q=KN+n*r;q[0]+=0;q[0]*=1-.18*np.clip(-n[1],0,1);return q
v,f,uv=grid(28,14,knot);sc.append((v,f,uv*.5))
v,f=merge([(a,b) for a,b,_ in sc]);v,f2=v,f;uv=np.vstack([c for*_,c in sc]);add('scarf','scarf',v,f,uv,near(v,24))
for n in('blouse','shirt'):parts[n]['v']=tuck(parts[n]['v'])
# ---------- crease-aware corner normals, 4 weights, save
out={}
for n,q in parts.items():
    v,f=q['v'],q['f'].astype(int);t=v[f];fn=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]);ar=np.linalg.norm(fn,axis=1);k=ar>1e-12;f=f[k];fn=fn[k];nn=fn/ar[k][:,None]
    key=np.unique(np.round(v*2e4),axis=0,return_inverse=True)[1].ravel();cr=np.cos(np.radians({'skirt':50,'sole':40,'buttons':40}.get(n,62)))
    lst=[[] for _ in range(key.max()+1)]
    for i,t in enumerate(f):
        for x in t:lst[key[x]].append(i)
    vi=[];no=[];seen={};fi=[]
    for i,t in enumerate(f):
        for x in t:
            l=np.array(lst[key[x]]);l=l[nn[l]@nn[i]>cr];m=fn[l].sum(0);m/=np.linalg.norm(m)+1e-12;kk=(x,*np.round(m*40).astype(int))
            if kk not in seen:seen[kk]=len(vi);vi.append(x);no.append(m)
            fi.append(seen[kk])
    w=q['w'][vi];ji=np.argsort(-w,axis=1)[:,:4];ww=np.take_along_axis(w,ji,1);ww/=ww.sum(1,keepdims=True)
    out[n]=dict(mat=q['mat'],p=v[vi].round(5).ravel().tolist(),n=np.array(no).round(3).ravel().tolist(),uv=q['uv'][vi].round(4).ravel().tolist(),i=fi,j=ji.ravel().tolist(),w=ww.round(4).ravel().tolist());print(n,len(fi)//3)
json.dump(out,open('parts.json','w'))
