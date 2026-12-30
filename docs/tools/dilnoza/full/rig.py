import json,numpy as np,trimesh
g=json.load(open('fullgeo.json'));P={k:np.array(x['v']).reshape(-1,3) for k,x in g.items()}
R=json.load(open('refrig.json'));N=[b['n'] for b in R];I={n:i for i,n in enumerate(N)};W={b['n']:np.array(b['w']).reshape(4,4).T for b in R};PA={b['n']:b['p'] for b in R}
B='Bip01_'
sm=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
J={'Pelvis':(0,.870,.010),'Spine':(0,.985,.008),'Spine1':(0,1.097,.008),'Spine2':(0,1.208,.004),'Neck':(0,1.358,.000),'Head':(0,1.440,.014),'LEye':(.031,1.528,.1005),'REye':(-.031,1.528,.1005),'MJaw':(0,1.481,.041)}
e=P['eyes']
for s,q in(('L',e[:,0]>0),('R',e[:,0]<0)):J[s+'Eye']=tuple((e[q].min(0)+e[q].max(0))/2)
for s,k in(('L',1),('R',-1)):
    J.update({f'{s}_Clavicle':(.0626*k,1.318,.004),f'{s}_UpperArm':(.151*k,1.284,.004),f'{s}_Forearm':(.328*k,1.125,.020),f'{s}_Hand':(.518*k,.951,.051),f'{s}_Thigh':(.0886*k,.870,.010),f'{s}_Calf':(.095*k,.462,.024),f'{s}_Foot':(.1134*k,.078,.006),f'{s}_Toe0':(.1166*k,.014,.108)})
J={B+k:np.array(v,float) for k,v in J.items()}
ref={n:W[n][:3,3] for n in N}
def turn(a,b):
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);v=np.cross(a,b);c=a@b;K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);return np.eye(3)+K+K@K/(1+c)
Q={}
for s in'LR':
    for a,b in(('UpperArm','Forearm'),('Forearm','Hand'),('Thigh','Calf'),('Calf','Foot')):Q[f'{B}{s}_{a}']=turn(ref[f'{B}{s}_{b}']-ref[f'{B}{s}_{a}'],J[f'{B}{s}_{b}']-J[f'{B}{s}_{a}'])
    h=f'{B}{s}_Hand';kn=np.mean([ref[f'{B}{s}_Finger{i}'] for i in(1,2,3,4)],0)-ref[h];hv=P['hands'][(P['hands'][:,0]>0)==(s=='L')];far=hv[np.argsort(np.abs(np.abs(hv[:,0])-.560))[:120]].mean(0)-J[h]
    print(s,'hand dir ref',kn/np.linalg.norm(kn),'new',far/np.linalg.norm(far));Q[h]=turn(kn,far)
    f=ref[f'{B}{s}_Toe0']-ref[f'{B}{s}_Foot'];t=J[f'{B}{s}_Toe0']-J[f'{B}{s}_Foot'];f[1]=t[1]=0;Q[f'{B}{s}_Foot']=Q[f'{B}{s}_Toe0']=turn(f,t)
# new bind matrices; bones without a landmark keep their offset from the parent
WN={}
order=[];
def visit(n):
    if n in order:return
    if PA[n] in I:visit(PA[n])
    order.append(n)
for n in N:visit(n)
for n in order:
    p=PA[n];q=Q.get(n)
    if q is None:
        q=np.eye(3);a=p
        while a in I:
            if a in Q:q=Q[a];break
            a=PA[a]
        if n.endswith(('Pelvis','Spine')):q=np.eye(3)
    m=W[n].copy();m[:3,:3]=q@W[n][:3,:3];m[:3,3]=J[n] if n in J else (WN[p]@np.linalg.inv(W[p])@W[n])[:3,3];WN[n]=m
def Wt(n):return np.zeros((n,len(N)))
def knots(y,ks):
    w=Wt(len(y));ys=[k[0] for k in ks];i=np.clip(np.searchsorted(ys,y)-1,0,len(ks)-2);a=np.array(ys)[i];b=np.array(ys)[i+1];t=sm(y,a,b);r=np.arange(len(y))
    c=np.array([I[B+k[1]] for k in ks]);np.add.at(w,(r,c[i]),1-t);np.add.at(w,(r,c[i+1]),t);return w
SP=[(.93,'Pelvis'),(1.03,'Spine'),(1.14,'Spine1'),(1.245,'Spine2'),(1.330,'Spine2'),(1.392,'Neck'),(1.448,'Head')]
def mix(w,n,k):w*=(1-k)[:,None];w[:,I[B+n]]+=k
def spine(v):return knots(v[:,1],SP)
def torso(v):
    w=spine(v)
    for s,k in(('L',1),('R',-1)):
        x=v[:,0]*k;mix(w,f'{s}_Clavicle',.65*sm(x,.045,.115)*sm(v[:,1],1.19,1.29));mix(w,f'{s}_UpperArm',.45*sm(x,.105,.155)*sm(v[:,1],1.16,1.24))
    return w
def sleeve(v,s):
    U,F,H=[J[f'{B}{s}_{n}'] for n in('UpperArm','Forearm','Hand')];a=(F-U)/np.linalg.norm(F-U);b=(H-F)/np.linalg.norm(H-F);t=(v-U)@a;u=(v-F)@b
    w=torso(v);mix(w,f'{s}_UpperArm',sm(t,-.045,.075));mix(w,f'{s}_Forearm',sm(u,-.040,.040));return w
def comps(n):
    m=trimesh.Trimesh(P[n],np.array(g[n]['i']).reshape(-1,3),process=False);key=np.unique(np.round(P[n]*1e5).astype(int),axis=0,return_inverse=True)[1].ravel();fk=key[m.faces]
    from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
    r=np.r_[fk[:,0],fk[:,1]];c=np.r_[fk[:,1],fk[:,2]];k=key.max()+1;return connected_components(coo_matrix((np.ones(len(r)),(r,c)),shape=(k,k)),directed=False)[1][key]
O={}
LIP0=1.4632;UH=lambda y:np.where(y>1.4577,1.41+(y-1.41)/1.05,y)
v=P['sweater'];c=comps('sweater');w=torso(v)
for k in set(c):
    q=c==k;x=v[q][:,0]
    if np.abs(x).max()>.25:s='L' if x.mean()>0 else 'R';w[q]=sleeve(v[q],s);print('sleeve',s,q.sum())
O['sweater']=w
v=P['hands'];w=Wt(len(v))
for s,k in(('L',1),('R',-1)):
    q=v[:,0]*k>0;H=J[f'{B}{s}_Hand'];b=(H-J[f'{B}{s}_Forearm']);b/=np.linalg.norm(b);z=sm((v[q]-H)@b,-.018,.018);a=Wt(q.sum());a[:,I[f'{B}{s}_Forearm']]=1-z;a[:,I[f'{B}{s}_Hand']]=z;w[q]=a
O['hands']=w
v=P['face'].copy();v[:,1]=UH(v[:,1]);v[:,2]=.02+(v[:,2]-.02)/1.05;v[:,0]/=1.05;y=v[:,1]+.95*np.maximum(0,v[:,2]-.045);w=knots(y,SP);O['face']=w
# jaw: everything below the lip line at the front, fading towards the ears and under the chin
lip=1.4632;front=sm(v[:,2],.030,.085);below=np.where((np.abs(v[:,0])<.024)&(v[:,2]>.085),sm(-v[:,1],-lip-.0006,-lip+.0006),sm(-v[:,1],-lip-.012,-lip+.012))
O['jawtest']=front*below*sm(v[:,1],1.385,1.425);tap=1-sm(np.abs(v[:,0]),.004,.0275);k=sm(-v[:,1],-1.458,-1.435);mix(w,'MJaw',O.pop('jawtest')*(tap+(1-tap)*k)*.55)
for n in('hair','brows','lashes'):w=Wt(len(P[n]));w[:,I[B+'Head']]=1;O[n]=w
w=Wt(len(e));w[e[:,0]>0,I[B+'LEye']]=1;w[e[:,0]<0,I[B+'REye']]=1;O['eyes']=w
v=P['teeth'];w=Wt(len(v));c=comps('teeth')
for k in set(c):q=c==k;w[q,I[B+('Head' if v[q][:,1].mean()>1.463 else 'MJaw')]]=1
O['teeth']=w
O['braid']=knots(P['braid'][:,1],[(1.0,'Spine2'),(1.290,'Spine2'),(1.425,'Head')]);O['scarf']=knots(P['scarf'][:,1],[(1.0,'Spine1'),(1.14,'Spine1'),(1.245,'Spine2'),(1.330,'Spine2'),(1.43,'Neck')])
def leg(v,s,sk=False):
    w=Wt(len(v));y=v[:,1];k=sm(-y,-.462-.05,-.462+.05);f=sm(-y,-.105,-.060);w[:,I[f'{B}{s}_Thigh']]=1-k;w[:,I[f'{B}{s}_Calf']]=k*(1-f);w[:,I[f'{B}{s}_Foot']]=k*f;return w
v=P['tights'];w=Wt(len(v))
for s,k in(('L',1),('R',-1)):q=v[:,0]*k>0;w[q]=leg(v[q],s)
O['tights']=w
v=P['shoes'];w=Wt(len(v))
for s,k in(('L',1),('R',-1)):
    q=v[:,0]*k>0;t=sm(v[q][:,2],.080,.130);a=Wt(q.sum());a[:,I[f'{B}{s}_Foot']]=1-t;a[:,I[f'{B}{s}_Toe0']]=t;w[q]=a
O['shoes']=w
v=P['skirt'];y=v[:,1];t=sm(-y,-.89,-.55)*.90;s=sm(v[:,0],-.125,.125);k=sm(-y,-.53,-.38)*.45*sm(-v[:,2],-.08,.08);w=spine(v)*(1-t)[:,None]
for n,q in(('L',s),('R',1-s)):w[:,I[f'{B}{n}_Thigh']]+=t*q*(1-k);w[:,I[f'{B}{n}_Calf']]+=t*q*k
O['skirt']=w
out={'names':N,'bind':{n:WN[n].T.ravel().tolist() for n in N},'parts':{}}
for n,w in O.items():
    j=np.argsort(-w,axis=1)[:,:4];a=np.take_along_axis(w,j,1);a/=a.sum(1,keepdims=True);j[a<1e-4]=0;a[a<1e-4]=0;a/=a.sum(1,keepdims=True);out['parts'][n]={'j':j.ravel().tolist(),'w':a.round(5).ravel().tolist()}
json.dump(out,open('rig.json','w'));print('ok')
