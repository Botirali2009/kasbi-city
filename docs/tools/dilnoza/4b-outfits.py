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
def near(v,k=48):
    dd,i=wt.query(v,k);q=1/(dd+.03)**2;return (tw[i]*q[...,None]).sum(1)/q.sum(1)[:,None]
def tuck(v,w):
    aw=sum(w[:,i] for n,i in NI.items() if any(q in n for q in('UpperArm','Forearm','Hand','Finger')))
    m=sm(arm(v),.004,.020)*sm(neck(v),-.004,.004)*(1-sm(aw,.45,.85))*sm(v[:,1],1.17,1.20)
    w=w*(1-m[:,None])+near(v)*m[:,None]
    for _ in range(3):
        s_=sdfat(VU,v);v=v-grad(VU,v)*(np.clip(s_+.013,0,.05)*m)[:,None]
    return v,w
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
import sys
K=sys.argv[1]
from scipy.interpolate import CubicSpline
def arm(q):
    a=.150-np.abs(q[:,0]);b=1.262-q[:,1];k=.045;h=np.clip(.5+.5*(a-b)/k,0,1);return b*(1-h)+a*h+k*h*(1-h)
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
def front(x,y,F=U,off=0.):
    """z of the front of the vest at (x,y)"""
    zz=np.linspace(.2,-.1,240);q=np.stack([np.full(240,x),np.full(240,y),zz],1);s=sdfat(F,q)-off;i=np.argmax(s<=0);return zz[i]
# buttons and placket
def merge(ms):
    v=[];f=[];n=0
    for a,b in ms:v.append(a);f.append(np.asarray(b)+n);n+=len(a)
    return np.vstack(v),np.vstack(f)
def grid(nu,nv,fn,closed=False):
    g=np.array([[fn(i/nu,j/nv) for i in range(nu+1)] for j in range(nv+1)]);f=[]
    for j in range(nv):
        for i in range(nu):
            a=j*(nu+1)+i;f+=[[a,a+1,a+nu+2],[a,a+nu+2,a+nu+1]]
    uv=np.array([[i/nu,j/nv] for j in range(nv+1) for i in range(nu+1)]);return g.reshape(-1,3),np.array(f),uv
def legw(v,calf=.55):
    y=v[:,1];t=sm(-y,-.93,-.55)*.88;s=sm(v[:,0],-.13,.13);k=sm(-y,-.56,-.36)*calf*sm(-v[:,2],-.06,.10);w=np.zeros((len(v),NJ));w[:,NI['Bip01_Pelvis']]=1-t
    for n,q in(('L',s),('R',1-s)):w[:,NI[f'Bip01_{n}_Thigh']]=t*q*(1-k);w[:,NI[f'Bip01_{n}_Calf']]=t*q*k
    return w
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
# ---------- teenage build: narrower shoulders and torso, flat straight front, slim arms and legs
CL=.80  # clavicle length factor, mirrored in 5-assemble.mjs
def axis_scale(v,a,b,k):
    d_=(b-a)/np.linalg.norm(b-a);t=(v-a)@d_;c=a+t[:,None]*d_;return c+(v-c)*k
def slim(v,w,name):
    x,y,z=v.T;up=sm(y,1.36,1.46);k=.875+.125*up;bump=np.exp(-((y-1.235)/.075)**2);fr=sm(z,-.03,.05)
    zc=-.02;kz=(.90+.10*up)*(1-.32*bump*fr);o=np.stack([x*k,y,zc+(z-zc)*kz],1)
    if name in('sweater','cardigan','cband') and K=='B':q_=.0065*sm(-y,-1.09,-1.0);r_=np.hypot(o[:,0],o[:,2]-zc)+1e-9;o[:,0]+=o[:,0]/r_*q_;o[:,2]+=(o[:,2]-zc)/r_*q_
    if name=='skirt':o[:,1]=np.where(y>.975,y,.975-(.975-y)*.80)
    if name in('tights','shoe','sole'):o=v.copy()
    for sd in'LR':
        U_,F_,H_=[J[f'Bip01_{sd}_{n}'] for n in('UpperArm','Forearm','Hand')];C_=J[f'Bip01_{sd}_Clavicle'];dl=(U_-C_)*(CL-1)
        wu=w[:,NI[f'Bip01_{sd}_UpperArm']];tree_=[i for n,i in NI.items() if n.startswith(f'Bip01_{sd}_') and any(q in n for q in('Hand','Finger'))];wh=w[:,tree_].sum(1);wf=w[:,NI[f'Bip01_{sd}_Forearm']];tw_=[i for n,i in NI.items() if f'_{sd}_' in n and 'Twist' in n and 'Fore' in n];wf=wf+(w[:,tw_].sum(1) if tw_ else 0)
        a=axis_scale(v,U_,F_,.86)+dl;b=axis_scale(v,F_,H_,.88)+dl;c_=H_+(v-H_)*.93+dl;W_=np.clip(wu+wf+wh,0,1)[:,None]
        o=o*(1-W_)+(a*wu[:,None]+b*wf[:,None]+c_*wh[:,None])/np.maximum(wu+wf+wh,1e-6)[:,None]*W_
        if name=='tights':
            T_,K_,A_=[J[f'Bip01_{sd}_{n}'] for n in('Thigh','Calf','Foot')];g=(v[:,0]>0)==(sd=='L');q=axis_scale(v,K_,A_,.89);kk=sm(v[:,1],.10,.17)[:,None];o[g]=(v*(1-kk)+q*kk)[g]
    return o

cen=V.mean(1);ALL={'A':('dress',),'B':('dress','cardigan'),'C':('sweater','skirt','scarf')}[K]
EDGE={'A':.004,'B':.010,'C':.013}[K];DEP={'A':.010,'B':.005,'C':.008}[K]
def wall(F,x=.158,x0=.24,EDGE=EDGE):return gaussian_filter(smax(F+EDGE*sm(np.abs(X),.095,.150)*sm(Y,1.20,1.27),np.abs(X)-lerp(Y,[1.08,1.19,1.30],[x0,x+.007,x]),.012),.8)
def seam(v,f,s,per):
    """cylindrical uv in cloth widths; triangles that cross the back seam get their own vertices"""
    u=np.arctan2(v[:,0],v[:,2]+.02)/(2*np.pi)*per;uv=np.c_[u,-v[:,1]/s];f=np.array(f).copy();v=list(v);uv=list(uv)
    for t in f:
        q=[uv[i][0] for i in t]
        if max(q)-min(q)>per/2:
            for k in range(3):
                if uv[t[k]][0]<0:v.append(v[t[k]]);uv.append(uv[t[k]]+[per,0]);t[k]=len(v)-1
    return np.array(v),f,np.array(uv)
def shell(F,keep,ratio=.075,ymin=.88,it=35):
    v,f,_,_=marching_cubes(F,0,spacing=(st,)*3);v=v+lo
    if trimesh.Trimesh(v,f,process=False).volume<0:f=f[:,::-1]
    v,f=clip(v,f,lambda q:np.minimum(.21-np.abs(q[:,0]),q[:,1]-ymin));v,f=blender(v,f,[('SMOOTH',dict(factor=.5,iterations=8)),('DECIMATE',dict(ratio=ratio))])
    for k in keep:v,f=clip(v,f,k)
    v,f=biggest(v,f);return even_armhole(v,f,it) if arm in keep else (v,f)
def thick(v,f,t):return blender(v,f,[('SOLIDIFY',dict(thickness=t,offset=-1,use_rim=True))])
def neck_round(rad,zc=-.066,low=1.375):return lambda q:np.maximum(np.hypot(q[:,0],(q[:,2]-zc)*.92)-rad,low-q[:,1])
def split(name,mat,tname,tmat,v,f,E,s,per):
    a,b=clip(v,f,E);a,b,u=seam(a,b,s,per);add(name,mat,a,b,u,near(a));a,b=clip(v,f,lambda q:-E(q));a,b,u=seam(a,b,s,per);add(tname,tmat,a,b,u,near(a))
# ---------- sleeves from the original arm, reshaped along the arm
def sleeves(mat,prof,cover,neckf,rip,s):
    m=p['sleeve']|(p['torso']&(np.abs(cen[:,0])>.122)&(cen[:,1]>1.215));v=V[m].reshape(-1,3);w=WS.reshape(-1,3,NJ)[m].reshape(-1,NJ);f=np.arange(len(v)).reshape(-1,3)
    _,i,inv=np.unique(np.round(v*1e5).astype(int),axis=0,return_index=True,return_inverse=True);v,w,f=v[i],w[i],inv.ravel()[f]
    n0=len(v);vw,f=trimesh.remesh.subdivide(np.c_[v],f,vertex_attributes=None) if False else (None,f)
    for _ in range(1):
        e=np.sort(np.vstack([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),1);u,q=np.unique(e,axis=0,return_inverse=True);q=q.ravel().reshape(3,-1).T+len(v)
        v=np.vstack([v,v[u].mean(1)]);w=np.vstack([w,w[u].mean(1)]);f=np.vstack([np.c_[f[:,0],q[:,0],q[:,2]],np.c_[f[:,1],q[:,1],q[:,0]],np.c_[f[:,2],q[:,2],q[:,1]],q])
    uv=np.zeros((len(v),2));g=v.copy()
    for sd in'LR':
        U_,F_,H_=[J[f'Bip01_{sd}_{n}'] for n in('UpperArm','Forearm','Hand')];k=(v[:,0]>0)==(sd=='L');x=v[k]
        a=(F_-U_);la=np.linalg.norm(a);a=a/la;b=(H_-F_);lb=np.linalg.norm(b);b=b/lb;ta=(x-U_)@a/la;tb=(x-F_)@b/lb
        lower=sm(ta,.93,1.07)[:,None];t=np.where(ta<1,np.minimum(ta,1),1+np.maximum(tb,0));c=(U_+np.outer(ta*la,a))*(1-lower)+(F_+np.outer(tb*lb,b))*lower;r=x-c
        ref=np.array([0,0,1.]);ax_=a*(1-lower)+b*lower;e1=ref-ax_*(ax_@ref)[:,None];e1/=np.linalg.norm(e1,axis=1)[:,None];e2=np.cross(ax_,e1);an=np.arctan2((r*e2).sum(1),(r*e1).sum(1))
        kk=np.interp(t,*prof);aw=sm(t,-.05,.25);rr=rip*np.interp(t,[0,.3,1,1.7,1.95],[.8,.3,.6,1.2,.3])*(np.sin(an*7+t*3)+.5*np.sin(an*12+1-t*5));kk=1+(kk-1)*np.maximum(aw,sm(t,-.1,.1))+rr*aw
        g[k]=c+r*kk[:,None];uv[k]=np.c_[an/(2*np.pi)*(.30/s),t*.27/s]
    # own vertices where the angle wraps
    f=f.copy();g=list(g);uv=list(uv);w=list(w);per=.30/s
    for t in f:
        q=[uv[i][0] for i in t]
        if max(q)-min(q)>per/2:
            for k in range(3):
                if uv[t[k]][0]<0:g.append(g[t[k]]);w.append(w[t[k]]);uv.append(uv[t[k]]+[per,0]);t[k]=len(g)-1
    g,w,uv=np.array(g),np.array(w),np.array(uv);g,w=tuck(g,w,cover,neckf);add('sleeves',mat,g,f,uv,w)
def tuck(v,w,F,neckf):
    aw=sum(w[:,i] for n,i in NI.items() if any(q in n for q in('UpperArm','Forearm','Hand','Finger')))
    m=sm(arm(v),.004,.020)*sm(neckf(v),-.004,.004)*(1-sm(aw,.45,.85))*sm(v[:,1],1.17,1.20);w=w*(1-m[:,None])+near(v)*m[:,None]
    for _ in range(3):v=v-grad(F,v)*(np.clip(sdfat(F,v)+DEP,0,.05)*m)[:,None]
    return v,w
# ---------- soft gathered skirt
def gown(mat,top,hem,tier,s,per,flare=1.,folds=(13,21)):
    rows=22;n=132;ys_=np.r_[top,np.linspace(top-.03,hem,rows)];sv=[];uv=[]
    yy=[.42,.55,.70,.82,.90,.98,1.045,1.09];rx=[.262,.246,.226,.207,.192,.170,.150,.144];rf=[.198,.183,.163,.144,.130,.114,.098,.090];rb=[.236,.222,.205,.187,.168,.138,.120,.114]
    for j,y in enumerate(ys_):
        t=np.clip((1.03-y)/.6,0,1);amp=.0022+.0155*t**1.15;ex=0
        if tier and y<tier:ex=.010*sm(tier-y,0,.02);amp+=.004*sm(tier-y,0,.03)
        for i in range(n+1):
            a=i/n*2*np.pi;S_,C_=np.sin(a),np.cos(a);e=2.15;fl=1+(flare-1)*t;r=1/((abs(S_)/(np.interp(y,yy,rx)*fl))**e+(abs(C_)/(np.interp(y,yy,rf if C_>0 else rb)*fl))**e)**(1/e)
            ph=a+.12*np.sin(a*3+1)+.03*np.sin(y*9);q=.62*np.sin(ph*folds[0])+.38*np.sin(ph*folds[1]+1.7);q=np.sign(q)*abs(q)**.85
            if tier and y<tier:q=.6*q+.4*np.sin(a*34)*sm(y,hem-.05,tier)
            r+=amp*q+ex;sv.append([S_*r,y+(.006*np.sin(a*2+.5)+.004*q)*t*t,C_*r-.012*(y>0)]);uv.append([i/n*per,-y/s])
    W=n+1;f=[]
    for j in range(len(ys_)-1):
        for i in range(n):a=j*W+i;f+=[[a,a+W+1,a+1],[a,a+W,a+W+1]]
    sv=np.array(sv);kw=sm(sv[:,1],.89,.97)[:,None];add('gown',mat,sv,f,uv,legw(sv,.4)*(1-kw)+near(sv)*kw)
S2=gaussian_filter(S,2.4);waist=lambda q:q[:,1]-1.045
if'dress'in ALL:
    BF=gaussian_filter(smin(S2-.004,col+.012*sm(-np.abs(Y-1.07),-.12,0),.02),1.6);BW=wall(BF,.152,EDGE=.004);NK=neck_round(.088)
    v,f=shell(BW,[lambda q:q[:,1]-1.04,arm if K=='A' else (lambda q:.120-np.abs(q[:,0])+.2*sm(-q[:,1],-1.17,-1.10)),NK],ymin=1.0)
    v,f=thick(v,f,.003);PS=.21
    split('bodice','print','nband','trim',v,f,lambda q:NK(q)-.010,PS,5)
    gown('print',1.075,.43,.60 if K=='B' else 0,PS,6)
    v,f=shell(gaussian_filter(BF,1.)-.0085,[lambda q:.019-np.abs(q[:,1]-1.052)],ratio=.12,ymin=1.0);v,f=thick(v,f,.004);v,f,u=seam(v,f,.12,8);add('belt','trim',v,f,u,near(v))
    if K=='A':sleeves('print',([-.2,0,.2,.55,1,1.45,1.72,1.86,2.],[1.0,1.16,1.24,1.14,1.14,1.42,1.50,1.10,1.0]),BW,NK,.045,PS)
if'cardigan'in ALL:
    CF=wall(gaussian_filter(smin(BF-.010,U-.002,.02),1.),.158,EDGE=.008);NC=neck_round(.100,low=1.36)
    op=lambda q:np.where(q[:,2]>-.02,np.abs(q[:,0])-(.030+.030*sm(q[:,1],1.05,1.36)+.018*sm(-q[:,1],-1.12,-.95)),.1)
    v,f=shell(CF,[lambda q:q[:,1]-.945,arm,NC,op],ratio=.11,ymin=.92);v,f=thick(v,f,.005)
    split('cardigan','knit','cband','rib',v,f,lambda q:np.minimum(np.minimum(NC(q),op(q))-.013,(q[:,1]-.945)-.028),.12,8)
    sleeves('knit',([-.2,0,.3,1,1.5,1.75,1.88,2.],[1.0,1.10,1.18,1.20,1.30,1.32,1.08,1.05]),CF,NC,.02,.12)
if'sweater'in ALL:
    SF=wall(gaussian_filter(U-.006,1.4),.162);NS=neck_round(.086)
    v,f=shell(SF,[lambda q:q[:,1]-.955,arm,NS],ymin=.93)
    # a soft blouson: the cloth gathers in at the ribbed hem
    k=sm(-v[:,1],-1.02,-.955);v[:,0]*=1-.015*k;v[:,2]=-.02+(v[:,2]+.02)*(1-.015*k)
    v,f=thick(v,f,.006);split('sweater','knit','cband','rib',v,f,lambda q:np.minimum(NS(q)-.014,(q[:,1]-.955)-.036),.12,8)
    sleeves('knit',([-.2,0,.3,1,1.5,1.72,1.86,2.],[1.02,1.16,1.30,1.32,1.46,1.50,1.12,1.06]),SF,NS,.03,.12)
    gown('print',1.06,.43,0,.21,6,1.0,(11,17))
if'scarf'in ALL:
    sc=[]
    for lp,(R,yy0,dr,th) in enumerate([(.080,1.448,.040,.024),(.094,1.424,.066,.026)]):
        def ring(u,t):
            a=t*2*np.pi+.4*lp;b=u*2*np.pi;fr=.5+.5*np.cos(a);c=np.array([np.sin(a)*R*1.04,yy0-dr*fr**1.5+.012*(1-fr),-.066+np.cos(a)*R*(1.05+.22*fr)])
            o_=np.array([np.sin(a),0,np.cos(a)]);k=1+.13*np.sin(b*5+a*2+lp)+.07*np.sin(b*3-a*3)
            return c+o_*np.cos(b)*th*.62*k+np.array([0,1,0])*np.sin(b)*th*1.15*k+o_*(-.30*np.sin(b)*th)
        v,f,uv=grid(26,60,ring);cc=v.reshape(61,27,3)[:,:-1].mean(1)
        for it in range(4):  # lift each cross-section until its lowest side touches the sweater
            d_=sdfat(SF,v).reshape(61,27).min(1);g_=grad(SF,cc);cc_=np.clip(.004-d_,0,.02);cc_=(np.roll(cc_,1)+cc_*2+np.roll(cc_,-1))/4;v=(v.reshape(61,27,3)+(g_*cc_[:,None])[:,None]).reshape(-1,3);cc=cc+g_*cc_[:,None]
        v=v.reshape(61,27,3);v[-1]=v[0];v=v.reshape(-1,3);sc.append((v,f,uv*[1.3,5]))
    for sgn,L,x0,sl in((1,.225,.034,.10),(1,.175,.060,.22)):
        def tl(u,t):
            wd=.017+.016*sm(t,0,.45);x=x0+sl*L*t+(u-.5)*2*wd;y=1.352-L*t-(.004*np.sin(u*np.pi*7) if t==1 else 0);return [x,y,front(x,y,SF,.006)+.012*(1-t)**2+.004+.0045*np.cos((u-.5)*np.pi*4.4+x0*60)*(1-.4*t)+(.008 if L>.2 else 0)]
        v,f,uv=grid(16,22,tl);v,f=blender(v,f,[('SOLIDIFY',dict(thickness=.003,offset=0,use_rim=True))]);sc.append((v,f,np.c_[v[:,0]*8,v[:,1]*8]))
    v,f=merge([(a,b) for a,b,_ in sc]);add('scarf','scarf',v,f,np.vstack([c for*_,c in sc]),near(v,60))
source('hands',p['hands']&(cen[:,1]>.6),'skin');source('refhead',p['MT']==1,'head');source('refhair',p['MT']==2,'hair')
for n,q in parts.items():
    if not n.startswith('ref'):q['v']=slim(q['v'],q['w'],n)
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
json.dump(out,open(f'parts_{K}.json','w'))
