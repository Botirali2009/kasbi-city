import { NodeIO } from '@gltf-transform/core';import { prune } from '@gltf-transform/functions';import fs from 'fs';import sharp from 'sharp';
const d=await new NodeIO().read('dilnoza_ref.glb');const R=d.getRoot(),buf=R.listBuffers()[0];const P=JSON.parse(fs.readFileSync(`parts_${process.argv[3]}.json`));const nohead=process.argv[2]==='nohead';
const sk=R.listSkins()[0],J=sk.listJoints();for(const j of J)if(/_[LR]_UpperArm$/.test(j.getName()))j.setTranslation(j.getTranslation().map(x=>x*.80));const inv=m=>{const r=[m[0],m[4],m[8],m[1],m[5],m[9],m[2],m[6],m[10]].map(x=>x);const s2=m[0]**2+m[1]**2+m[2]**2;const q=r.map(x=>x/s2);return [q[0],q[1],q[2],0,q[3],q[4],q[5],0,q[6],q[7],q[8],0,-(q[0]*m[12]+q[3]*0+q[1]*m[13]*0),0,0,1].map((x,i)=>i<12||i>14?x:-(q[i-12]*m[12]+q[i-9]*m[13]+q[i-6]*m[14]))};
const ib=sk.getInverseBindMatrices();ib.setArray(new Float32Array(J.flatMap(j=>inv(j.getWorldMatrix()))));
const tex=R.listTextures();// blouse: paint the bare chest and the necklace area white
{const {data,info}=await sharp(Buffer.from(tex[0].getImage())).raw().toBuffer({resolveWithObject:true});const w=info.width,c=info.channels;for(let y=Math.round(.44*w);y<.60*w;y++)for(let x=Math.round(.465*w);x<.535*w;x++){const i=(y*w+x)*c;if(data[i]-data[i+2]>14){data[i]=226;data[i+1]=227;data[i+2]=224}}
tex[0].setImage(await sharp(data,{raw:{width:w,height:info.height,channels:c}}).jpeg({quality:92}).toBuffer()).setMimeType('image/jpeg')}
const old=R.listMaterials();const M={};const mk=(n,o)=>{const m=d.createMaterial(n).setRoughnessFactor(o.r).setMetallicFactor(o.m??0).setDoubleSided(true);if(o.c)m.setBaseColorFactor([...o.c,1]);if(o.t)m.setBaseColorTexture(o.t);if(o.a)m.setAlphaMode('MASK').setAlphaCutoff(.4);return M[n]=m};
const lin=h=>[16,8,0].map(s=>{const c=(h>>s&255)/255;return c<.04045?c/12.92:((c+.055)/1.055)**2.4});
const ST={A:{knit:[30,40,70],trim:0xe6dfcd,tights:0x23273a,shoe:0x1a2036},B:{knit:[126,152,184],trim:0x7f9ab8,rib:0x7690b0,tights:0xcfc6ba,shoe:0x5a3826},C:{knit:[232,223,205],trim:0xe0d6c2,rib:0xd9ceb8,scarf:0x3f78c4,tights:0x262a38,shoe:0x5a3826}}[process.argv[3]];
const N=256,png=async(b,n,name)=>d.createTexture(name).setImage(await sharp(b,{raw:{width:n,height:n,channels:3}}).png().toBuffer()).setMimeType('image/png');
const nz=(x,y)=>{const q=Math.sin(x*127.1+y*311.7)*43758.5;return q-Math.floor(q)};
// ribbed knit: vertical ribs of small v-shaped stitches
const kb=Buffer.alloc(N*N*3);for(let y=0;y<N;y++)for(let x=0;x<N;x++){const u=(x%16)/16,a=Math.abs(u-.5)*2,s=((y+a*8)%8)/8;const k=.80+.22*(1-a*a)+.07*Math.sin(s*6.283)+(nz(x,y)-.5)*.05;for(let i=0;i<3;i++)kb[(y*N+x)*3+i]=Math.max(0,Math.min(255,ST.knit[i]*k))}
const kt=await png(kb,N,'knit');
const Q=1024,pb=Buffer.alloc(Q*Q*3),mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),st=(x,a,b)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
const vn=(x,s,m)=>{const i=Math.floor(x/s),f=x/s-i,h=q=>nz(((q%m)+m)%m,s);return h(i)+(h(i+1)-h(i))*f*f*(3-2*f)};
let pix;if(process.argv[3]==='A'){ // adras: warp-dyed medallions, edges feathered along the warp
 const W=[240,236,224],B=[34,62,128],T=[62,150,176],N0=[22,30,66],Y0=[226,178,74];
 pix=(x,y)=>{const j=(vn(x,3,342)-.5)*34+(vn(x,11,94)-.5)*30,yy=y+j,soft=.045;const cell=(cx,cy)=>{let dx=Math.abs(x-cx);dx=Math.min(dx,Q-dx);let dy=Math.abs(yy-cy)%Q;dy=Math.min(dy,Q-dy);const a=dy/262;return Math.pow(Math.pow(dx/(205*Math.max(.25,1-.35*a*a)),1.7)+Math.pow(a,1.7),1/1.7)};
 const r=Math.min(cell(256,256),cell(768,768)),r2=Math.min(cell(256,768),cell(768,256))*1.35;let c=B;c=mix(c,W,st(r2,1.30+soft,1.30-soft));c=mix(c,T,st(r2,1.10+soft,1.10-soft));c=mix(c,W,st(r2,.70+soft,.70-soft));c=mix(c,N0,st(r2,.52+soft,.52-soft));c=mix(c,Y0,st(r2,.24+soft,.24-soft));
 c=mix(c,W,st(r,1.12+soft,1.12-soft));c=mix(c,N0,st(r,.90+soft,.90-soft));c=mix(c,T,st(r,.72+soft,.72-soft));c=mix(c,W,st(r,.46+soft,.46-soft));c=mix(c,B,st(r,.26+soft,.26-soft));const k=.95+.05*Math.sin(x*1.57)+(nz(x,y>>3)-.5)*.05;return c.map(v=>v*k)}
}else if(process.argv[3]==='B'){ // cream cotton with small blue flowers
 const fl=[];let sd=7;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647;for(let t=0;t<4000&&fl.length<46;t++){const x=rnd()*Q,y=rnd()*Q,r=26+rnd()*20;if(fl.every(f=>{let a=Math.abs(f.x-x),b=Math.abs(f.y-y);a=Math.min(a,Q-a);b=Math.min(b,Q-b);return Math.hypot(a,b)>f.r+r+34}))fl.push({x,y,r,a:rnd()*6.28,c:[[78,112,172],[120,152,200],[52,78,134]][fl.length%3]})}
 pix=(x,y)=>{let c=[244,239,228];for(const f of fl){let dx=x-f.x,dy=y-f.y;if(dx>Q/2)dx-=Q;if(dx<-Q/2)dx+=Q;if(dy>Q/2)dy-=Q;if(dy<-Q/2)dy+=Q;const d=Math.hypot(dx,dy)/f.r;if(d>2)continue;const an=Math.atan2(dy,dx)-f.a;const pr=.62+.38*Math.abs(Math.cos(an*2.5));
  for(const la of[.9,2.6]){const u=dx*Math.cos(f.a+la)+dy*Math.sin(f.a+la),v=-dx*Math.sin(f.a+la)+dy*Math.cos(f.a+la),q=(u/f.r-1.15)/.55,e=Math.hypot(q,v/f.r/.2);c=mix(c,[122,146,112],st(e,1.1,.9))}
  c=mix(c,mix(f.c,[232,238,248],.35*(1-Math.min(1,d))),st(d/pr,1.06,.94));c=mix(c,[232,190,96],st(d,.27,.2))}const k=.97+.03*(((x>>1)+(y>>1))%2)+(nz(x,y)-.5)*.03;return c.map(v=>v*k)}
}else pix=(x,y)=>{const k=.95+.05*(((x+y)>>2)%2)+(nz(x,y)-.5)*.07+(vn(x,5,204)-.5)*.05;return [92,116,158].map(v=>v*k)};
for(let y=0;y<Q;y++)for(let x=0;x<Q;x++){const c=pix(x,y);for(let i=0;i<3;i++)pb[(y*Q+x)*3+i]=Math.max(0,Math.min(255,c[i]))}
const pt=await png(pb,Q,'print');
mk('print',{t:pt,r:.8});mk('rib',{c:lin(ST.rib??ST.trim),r:.93});mk('scarf',{c:lin(ST.scarf??ST.trim),r:.9});
mk('blouse',{t:tex[0],r:.85});mk('skin',{t:tex[0],r:.6});mk('head',{t:tex[1],r:.6});mk('hair',{t:tex[2],r:.6,a:1});mk('knit',{t:kt,r:.93});mk('trim',{c:lin(ST.trim),r:.92});mk('cotton',{c:lin(0xe6e7e4),r:.88});mk('button',{c:lin(0xdedfda),r:.35});mk('tights',{c:lin(ST.tights),r:.8});mk('leather',{c:lin(ST.shoe),r:.32});mk('sole',{c:lin(0x0c0b0b),r:.7});
const node=R.listNodes().find(n=>n.getMesh());const mesh=d.createMesh('dilnoza');node.setMesh(mesh);node.setMatrix([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
const ac=(t,a)=>d.createAccessor().setType(t).setArray(a).setBuffer(buf);let tot=0;
for(const [n,p] of Object.entries(P)){if(n.startsWith('ref')&&nohead)continue;tot+=p.i.length/3;mesh.addPrimitive(d.createPrimitive().setMaterial(M[p.mat]).setAttribute('POSITION',ac('VEC3',new Float32Array(p.p))).setAttribute('NORMAL',ac('VEC3',new Float32Array(p.n))).setAttribute('TEXCOORD_0',ac('VEC2',new Float32Array(p.uv))).setAttribute('JOINTS_0',ac('VEC4',new Uint8Array(p.j))).setAttribute('WEIGHTS_0',ac('VEC4',new Float32Array(p.w))).setIndices(ac('SCALAR',new Uint32Array(p.i))))}
await d.transform(prune());await new NodeIO().write(process.argv[4]??(nohead?'dilnoza_body.glb':'dbody.glb'),d);console.log('tris',tot);
