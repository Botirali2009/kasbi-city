import { NodeIO } from '@gltf-transform/core';import { ALL_EXTENSIONS } from '@gltf-transform/extensions';import sharp from 'sharp';
import fs from 'fs';const MJ=JSON.parse(fs.readFileSync('mouth.json'));
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);const d=await io.read('full.glb'),R=d.getRoot(),P=n=>R.listNodes().find(x=>x.getName()===n).getMesh().listPrimitives()[0];
// teeth peeked out at the corners of the closed lips
{const a=P('teeth').getAttribute('POSITION'),v=a.getArray().slice();for(let i=0;i<v.length;i+=3){v[i]*=.62;v[i+2]-=.011}a.setArray(v)}
// the neck goes further down and out under the scarf instead of ending in a visible edge
{const p=P('face'),a=p.getAttribute('POSITION'),v=a.getArray().slice(),S=(x,a,b)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
const uv=p.getAttribute('TEXCOORD_0'),U=uv.getArray().slice(),o=a.getArray();
// inside of the mouth: skin colour -> the dark line between the lips
const n=MJ.inner.length;for(const i of MJ.inner){U[i*2]=MJ.uv[0];U[i*2+1]=MJ.uv[1]}
{const c=new Uint8Array(o.length/3*4).fill(255);for(const i of MJ.inner){c[i*4]=70;c[i*4+1]=26;c[i*4+2]=26}p.setAttribute('COLOR_0',d.createAccessor().setType('VEC4').setNormalized(true).setArray(c).setBuffer(R.listBuffers()[0]))}console.log('mouth',n);uv.setArray(U);
for(let i=0;i<v.length;i+=3){const t=S(-v[i+1],-1.425,-1.385);if(!t)continue;const x=v[i],z=v[i+2]-.008,l=Math.hypot(x,z)||1;v[i]+=x/l*.007*t;v[i+2]+=z/l*(z<0?.001:.009)*t;v[i+1]-=.030*t}a.setArray(v)}
// the wisps by the ears crossed each other in a net: one thin wisp a side is left
{const p=P('hair');p.setAttribute('COLOR_0',d.createAccessor().setType('VEC4').setNormalized(true).setArray(new Uint8Array(MJ.a.flatMap(a=>[255,255,255,Math.round(a*255)]))).setBuffer(R.listBuffers()[0]));const v=p.getAttribute('POSITION').getArray(),ix=[...p.getIndices().getArray()],id=new Map(),par=[],K=i=>{const k=[0,1,2].map(q=>Math.round(v[i*3+q]*1e5)).join();if(!id.has(k)){id.set(k,par.length);par.push(par.length)}return id.get(k)},F=a=>{while(par[a]!==a)a=par[a]=par[par[a]];return a};
for(let t=0;t<ix.length;t+=3){const a=F(K(ix[t]));par[F(K(ix[t+1]))]=a;par[F(K(ix[t+2]))]=F(a)}
const C=new Map();for(let t=0;t<ix.length;t+=3){const r=F(K(ix[t])),c=C.get(r)??C.set(r,{t:[],lo:9,x0:9,x1:-9,zl:9}).get(r);c.t.push(t);for(let k=0;k<3;k++){const i=ix[t+k]*3;c.lo=Math.min(c.lo,v[i+1]);c.x0=Math.min(c.x0,v[i]);c.x1=Math.max(c.x1,v[i]);c.zl=Math.min(c.zl,v[i+2])}}
const w=[...C.values()].filter(c=>c.t.length===48&&c.zl>.07);console.log('wisps',w.length);const drop=new Set();for(const s of[-1,1]){const l=w.filter(c=>c.x0*s>0).sort((a,b)=>Math.abs(a.x1-a.x0)-Math.abs(b.x1-b.x0));l.slice(1).forEach(c=>c.t.forEach(t=>drop.add(t)))}
p.getIndices().setArray(new Uint32Array(ix.filter((_,i)=>!drop.has(i-i%3))))}
// brows were a few texels wide: drawn anew, hair by hair, along the same line
{const p=P('brows'),b=JSON.parse(fs.readFileSync('brow_uv.json')),ix=p.getIndices().getArray();p.getAttribute('TEXCOORD_0').setArray(new Float32Array(b.uv));p.getIndices().setArray(new Uint32Array([...ix].filter((_,i)=>b.keep[i/3|0])));p.getMaterial().setAlphaMode('BLEND').setRoughnessFactor(.9);R.listTextures().find(t=>t.getName()==='browsC').setImage(fs.readFileSync('brow_new.png'))}
// hair: warm dark brown, the parting fades towards the crown
{const t=R.listTextures().find(t=>t.getName()==='hairC'),{data,info}=await sharp(t.getImage()).ensureAlpha().raw().toBuffer({resolveWithObject:true}),W=info.width;
const at=(x,y)=>[...data.subarray((y*W+x)*4,(y*W+x)*4+4)];console.log(at(2020,200),at(2020,1000),at(2020,1900));
for(let y=0;y<W;y++)for(let x=0;x<W;x++){const i=(y*W+x)*4;if(x>=1990){const c=at(2020,y);const L=(data[i]+data[i+1]+data[i+2])/3;if(L>150){data[i]=196;data[i+1]=146;data[i+2]=118}else if(L>50){data[i]=92;data[i+1]=62;data[i+2]=46}continue}
if(x>=1880)continue;data[i]=Math.min(255,data[i]*1.5+5);data[i+1]=Math.min(255,data[i+1]*1.36+3);data[i+2]=Math.min(255,data[i+2]*1.24+2)}
t.setImage(await sharp(data,{raw:{width:W,height:W,channels:4}}).png().toBuffer())}
// a healthy look: fresher skin, clear eyes, fuller cheeks and neck, sturdier calves, a hint of a smile, head 5% larger
{for(const [n,s]of[['skinC','skinC2.png'],['eyeC','eyeC2.png']])R.listTextures().find(t=>t.getName()===n).setImage(fs.readFileSync(s)).setMimeType('image/png');
const S=(x,a,b)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)},G=(d,r)=>Math.exp(-(d/r)*(d/r)),each=(n,fn)=>{const a=P(n).getAttribute('POSITION'),v=a.getArray().slice(),q=[0,0,0];for(let i=0;i<v.length;i+=3){q[0]=v[i];q[1]=v[i+1];q[2]=v[i+2];fn(q);v.set(q,i)}a.setArray(v)};
each('face',q=>{const s=Math.sign(q[0]),ax=Math.abs(q[0]);const c=G(Math.hypot(ax-.048,(q[1]-1.483)*.9,(q[2]-.075)*.6),.024)*.0042;q[0]+=s*c;q[2]+=c*.45;
if(q[2]>.085){const m=G(Math.hypot(ax-.025,q[1]-1.465),.009);q[1]+=m*.0016;q[0]+=s*m*.0006}
const k=S(-q[1],-1.455,-1.425)*S(q[1],1.375,1.41)*S(-q[2],-.075,-.045);q[0]*=1+.10*k;q[2]=.008+(q[2]-.008)*(1+.07*k)});
each('tights',q=>{const s=Math.sign(q[0]),cx=.092*s,cz=.004+.018*S(q[1],.2,.45),k=1+.13*S(q[1],.09,.2)*(1-S(q[1],.30,.39))-.10*S(q[1],.36,.44);q[0]=cx+(q[0]-cx)*k;q[2]=cz+(q[2]-cz)*k});
const H=q=>{const k=.05*S(q[1],1.395,1.455);q[0]*=1+k;q[2]=.02+(q[2]-.02)*(1+k);q[1]=1.41+(q[1]-1.41)*(1+k)};for(const n of['face','eyes','brows','lashes','hair','braid','teeth'])each(n,H);each('face',q=>{const k=1-.07*S(q[1],1.603,1.628);q[0]*=k;q[1]=1.555+(q[1]-1.555)*k;q[2]=.02+(q[2]-.02)*k})}
// an average, healthy build instead of a thin one: the whole body 8% broader, evenly, with fuller sleeves and skirt
{const S=(x,a,b)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)},each=(n,fn)=>{const a=P(n).getAttribute('POSITION'),v=a.getArray().slice(),q=[0,0,0];for(let i=0;i<v.length;i+=3){q[0]=v[i];q[1]=v[i+1];q[2]=v[i+2];fn(q);v.set(q,i)}a.setArray(v)};
const B=q=>{const k=1-S(q[1],1.33,1.40),s=Math.sign(q[0]),ax=Math.abs(q[0]);q[0]+=s*.08*k*Math.min(ax,.15);q[2]=.01+(q[2]-.01)*(1+.08*k*(1-S(ax,.13,.20)))};for(const n of['hands','sweater','skirt','scarf','tights','shoes'])each(n,B);
each('skirt',q=>{const k=1+.05*S(-q[1],-.90,-.55);q[0]*=k;q[2]=.01+(q[2]-.01)*k});
const seg=[[.152,1.284,.004],[.328,1.125,.020],[.518,.951,.051]];each('sweater',q=>{const s=Math.sign(q[0]),p=[Math.abs(q[0]),q[1],q[2]];let b=null,bd=9,T=0;for(let j=0;j<2;j++){const A=seg[j],C=seg[j+1],d=C.map((c,i)=>c-A[i]),L=d.reduce((a,x)=>a+x*x,0),t=Math.min(1,Math.max(0,p.reduce((a,x,i)=>a+(x-A[i])*d[i],0)/L)),c=A.map((a,i)=>a+d[i]*t),D=Math.hypot(...p.map((x,i)=>x-c[i]));if(D<bd){bd=D;b=c;T=j+t}}const k=1+.09*S(p[0],.16,.24)*(1-S(T,1.72,1.88));q[0]=s*(b[0]+(p[0]-b[0])*k);q[1]=b[1]+(p[1]-b[1])*k;q[2]=b[2]+(p[2]-b[2])*k})}
// a lighter complexion for the dim corridors: the face texture and the hands' part of the cloth texture
{const L=async(name,box)=>{const t=R.listTextures().find(t=>t.getName()===name),{data,info}=await sharp(t.getImage()).removeAlpha().raw().toBuffer({resolveWithObject:true}),W=info.width;const [x0,y0,x1,y1]=box.map((v,k)=>k<2?Math.floor(v*W)-2:Math.ceil(v*W)+2);console.log(name,x0,y0,x1,y1);for(let y=Math.max(0,y0);y<Math.min(W,y1);y++)for(let x=Math.max(0,x0);x<Math.min(W,x1);x++){const i=(y*W+x)*3;data[i]=Math.min(250,data[i]*1.09);data[i+1]=Math.min(250,data[i+1]*1.13);data[i+2]=Math.min(250,data[i+2]*1.14)}t.setImage(await sharp(data,{raw:{width:W,height:W,channels:3}}).png().toBuffer()).setMimeType('image/png')};
const bb=n=>{const a=P(n).getAttribute('TEXCOORD_0');return[...a.getMin([]),...a.getMax([])]};for(const n of['hands','skirt','scarf','tights','shoes'])console.log(n,bb(n));await L('skinC',[0,0,1,1]);await L('clothC',bb('hands'))}
await io.write('fix.glb',d);
