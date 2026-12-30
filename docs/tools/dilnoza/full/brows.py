import json,numpy as np
from PIL import Image,ImageDraw,ImageFilter
from scipy.interpolate import LinearNDInterpolator
from scipy.ndimage import map_coordinates,gaussian_filter
g=json.load(open('brow.json'));P=np.array(g['v']).reshape(-1,3);U=np.array(g['u']).reshape(-1,2);F=np.array(g['i']).reshape(-1,3)
main=U[:,0]*1024>800;im=np.asarray(Image.open('tx_browsC.png').convert('RGBA')).astype(float)[...,3]/255
X0,X1,Y0,Y1=-.060,.060,1.532,1.566;W,H=1800,510
gx,gy=np.meshgrid(np.linspace(X0,X1,W),np.linspace(Y1,Y0,H));uv=LinearNDInterpolator(P[main][:,:2],U[main])(gx,gy);m=map_coordinates(im,[np.nan_to_num(uv[...,1])*1024-.5,np.nan_to_num(uv[...,0])*1024-.5],order=1);m=gaussian_filter(m,6)
rng=np.random.default_rng(4);S=2;out=Image.new('L',(W*S,H*S),0);dr=ImageDraw.Draw(out)
for side in(-1,1):
    xs=[x for x in range(W) if (gx[0,x]*side>.004) and m[:,x].max()>.35];xs=np.array(xs);c=[];t=[]
    for x in xs:
        q=np.where(m[:,x]>.35)[0];c.append(q.mean());t.append(np.ptp(q)+1)
    o=np.argsort(np.abs(gx[0,xs]));xs=xs[o];c=np.array(c)[o];t=np.array(t)[o];pc=np.polyfit(xs,c,4);n=len(xs);print(side,gx[0,xs[0]].round(4),gx[0,xs[-1]].round(4),'thick mm',(t[::n//6]*(Y1-Y0)/H*1000).round(1))
    for k in range(520):
        f=rng.beta(1.05,1.15);x=xs[min(n-1,int(f*n))];th=np.interp(f,[0,.12,.45,.75,1],[34,46,46,34,10]);y=np.polyval(pc,x)+rng.uniform(-.5,.5)*th
        rel=(y-np.polyval(pc,x))/th;out_dir=np.sign(xs[-1]-xs[0]);slope=np.polyval(np.polyder(pc),x)*out_dir
        up=np.interp(f,[0,.15,.5,1],[1.3,.7,.28,.05])+rel*-.0;ang=slope-up*(1 if rel>-.1 else .35)+rng.normal(0,.1);Ls=np.interp(f,[0,.2,.7,1],[44,62,62,40])*rng.uniform(.75,1.15)
        pts=[];
        for j in range(9):
            s=j/8;a=ang+(slope-ang)*s*.75;px=x+out_dir*Ls*s*np.cos(np.arctan(a));py=y+Ls*s*np.sin(np.arctan(a));pts.append((px*S,py*S))
        w=rng.uniform(4.2,6.4)*S*.75;v=int(rng.uniform(120,205)*np.interp(f,[0,.12,1],[.55,1,1]))
        lay=Image.new('L',out.size,0) if 0 else None
        for j in range(8):dr.line([pts[j],pts[j+1]],fill=v,width=max(1,int(w*(1-j/8.5))))
A=np.asarray(out.resize((W,H),Image.LANCZOS)).astype(float);soft=gaussian_filter(A,9)*.75;A=np.maximum(gaussian_filter(A,.8),soft).clip(0,255)
A[:, :6]=0;A[:,-6:]=0;A[:6]=0;A[-6:]=0
rgb=np.zeros((H,W,4),np.uint8);rgb[...,:3]=(50,34,26);rgb[...,3]=(255*(A/255)**.8*.96);Image.fromarray(rgb).resize((1024,256),Image.LANCZOS).save('brow_new.png')
json.dump({'uv':np.c_[(P[:,0]-X0)/(X1-X0),(Y1-P[:,1])/(Y1-Y0)].ravel().tolist(),'keep':[int(main[f[0]]) for f in F]},open('brow_uv.json','w'))
bg=Image.new('RGBA',(1024,256),(205,155,125,255));bg.alpha_composite(Image.open('brow_new.png'));mm=Image.fromarray((m*255).astype(np.uint8)).resize((1024,256));o=Image.new('RGB',(1024,512));o.paste(bg.convert('RGB'));o.paste(mm,(0,256));o.save('bn.png')
