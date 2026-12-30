import { NodeIO } from '@gltf-transform/core';import { prune } from '@gltf-transform/functions';import fs from 'fs';import sharp from 'sharp';
const d=await new NodeIO().read('dilnoza_ref.glb');const R=d.getRoot(),buf=R.listBuffers()[0];const P=JSON.parse(fs.readFileSync('parts.json'));const nohead=process.argv[2]==='nohead';
const sk=R.listSkins()[0],J=sk.listJoints();for(const j of J)if(/_[LR]_UpperArm$/.test(j.getName()))j.setTranslation(j.getTranslation().map(x=>x*.80));const inv=m=>{const r=[m[0],m[4],m[8],m[1],m[5],m[9],m[2],m[6],m[10]].map(x=>x);const s2=m[0]**2+m[1]**2+m[2]**2;const q=r.map(x=>x/s2);return [q[0],q[1],q[2],0,q[3],q[4],q[5],0,q[6],q[7],q[8],0,-(q[0]*m[12]+q[3]*0+q[1]*m[13]*0),0,0,1].map((x,i)=>i<12||i>14?x:-(q[i-12]*m[12]+q[i-9]*m[13]+q[i-6]*m[14]))};
const ib=sk.getInverseBindMatrices();ib.setArray(new Float32Array(J.flatMap(j=>inv(j.getWorldMatrix()))));
const tex=R.listTextures();// blouse: paint the bare chest and the necklace area white
{const {data,info}=await sharp(Buffer.from(tex[0].getImage())).raw().toBuffer({resolveWithObject:true});const w=info.width,c=info.channels;for(let y=Math.round(.44*w);y<.60*w;y++)for(let x=Math.round(.465*w);x<.535*w;x++){const i=(y*w+x)*c;if(data[i]-data[i+2]>14){data[i]=226;data[i+1]=227;data[i+2]=224}}
tex[0].setImage(await sharp(data,{raw:{width:w,height:info.height,channels:c}}).jpeg({quality:92}).toBuffer()).setMimeType('image/jpeg')}
const old=R.listMaterials();const M={};const mk=(n,o)=>{const m=d.createMaterial(n).setRoughnessFactor(o.r).setMetallicFactor(o.m??0).setDoubleSided(true);if(o.c)m.setBaseColorFactor([...o.c,1]);if(o.t)m.setBaseColorTexture(o.t);if(o.a)m.setAlphaMode('MASK').setAlphaCutoff(.4);return M[n]=m};
const lin=h=>[16,8,0].map(s=>{const c=(h>>s&255)/255;return c<.04045?c/12.92:((c+.055)/1.055)**2.4});
const ST={A:{knit:[30,40,70],trim:0x7fb0e6,plaid:[[30,41,76],[66,98,152],[226,226,220]],bow:0x3f78c4},B:{knit:[112,115,122],trim:0x7a1f33,plaid:[[104,28,46],[44,46,60],[222,206,184]],bow:0x8c2239},C:{knit:[222,211,190],trim:0x26345c,plaid:[[38,50,86],[24,32,58],[196,176,140]],bow:0x26345c}}[process.argv[3]??'A'];
const N=256,png=async(b,n,name)=>d.createTexture(name).setImage(await sharp(b,{raw:{width:n,height:n,channels:3}}).png().toBuffer()).setMimeType('image/png');
const nz=(x,y)=>{const q=Math.sin(x*127.1+y*311.7)*43758.5;return q-Math.floor(q)};
// ribbed knit: vertical ribs of small v-shaped stitches
const kb=Buffer.alloc(N*N*3);for(let y=0;y<N;y++)for(let x=0;x<N;x++){const u=(x%16)/16,a=Math.abs(u-.5)*2,s=((y+a*8)%8)/8;const k=.80+.22*(1-a*a)+.07*Math.sin(s*6.283)+(nz(x,y)-.5)*.05;for(let i=0;i<3;i++)kb[(y*N+x)*3+i]=Math.max(0,Math.min(255,ST.knit[i]*k))}
const kt=await png(kb,N,'knit');
// woven tartan
const Q=512,pb=Buffer.alloc(Q*Q*3);const set=t=>t<.30?0:t<.34?1:t<.40?0:t<.415?2:t<.46?0:t<.72?1:t<.755?0:t<.77?2:t<.80?0:t<.84?1:0;
for(let y=0;y<Q;y++)for(let x=0;x<Q;x++){const tw=((x+y)>>1)%4<2,c=ST.plaid[set((tw?x:y)/Q)];const k=.93+.07*(tw?1:-.4)+(nz(x,y)-.5)*.07;for(let i=0;i<3;i++)pb[(y*Q+x)*3+i]=Math.max(0,Math.min(255,c[i]*k))}
const pt=await png(pb,Q,'plaid');
mk('blouse',{t:tex[0],r:.85});mk('skin',{t:tex[0],r:.6});mk('head',{t:tex[1],r:.6});mk('hair',{t:tex[2],r:.6,a:1});mk('knit',{t:kt,r:.93});mk('trim',{c:lin(ST.trim),r:.92});mk('plaid',{t:pt,r:.88});mk('bow',{c:lin(ST.bow),r:.55});mk('cotton',{c:lin(0xe6e7e4),r:.88});mk('button',{c:lin(0xdedfda),r:.35});mk('tights',{c:lin(0x1b1a1f),r:.8});mk('leather',{c:lin(0x121212),r:.32});mk('sole',{c:lin(0x0c0b0b),r:.7});
const node=R.listNodes().find(n=>n.getMesh());const mesh=d.createMesh('dilnoza');node.setMesh(mesh);node.setMatrix([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
const ac=(t,a)=>d.createAccessor().setType(t).setArray(a).setBuffer(buf);let tot=0;
for(const [n,p] of Object.entries(P)){if(n.startsWith('ref')&&nohead)continue;tot+=p.i.length/3;mesh.addPrimitive(d.createPrimitive().setMaterial(M[p.mat]).setAttribute('POSITION',ac('VEC3',new Float32Array(p.p))).setAttribute('NORMAL',ac('VEC3',new Float32Array(p.n))).setAttribute('TEXCOORD_0',ac('VEC2',new Float32Array(p.uv))).setAttribute('JOINTS_0',ac('VEC4',new Uint8Array(p.j))).setAttribute('WEIGHTS_0',ac('VEC4',new Float32Array(p.w))).setIndices(ac('SCALAR',new Uint32Array(p.i))))}
await d.transform(prune());await new NodeIO().write(process.argv[4]??(nohead?'dilnoza_body.glb':'dbody.glb'),d);console.log('tris',tot);
