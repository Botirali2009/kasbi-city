import { NodeIO } from '@gltf-transform/core';import fs from 'fs';
const d=await new NodeIO().read('dilnoza_ref.glb');const R=d.getRoot();const sk=R.listSkins()[0],J=sk.listJoints(),ib=sk.getInverseBindMatrices();
const mul=(a,b)=>{const o=[];for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o};
const M=J.map((j,i)=>mul(j.getWorldMatrix(),ib.getElement(i,[])));let dev=0;for(const m of M)m.forEach((x,i)=>dev=Math.max(dev,Math.abs(x-M[0][i])));console.log('dev',dev,M[0].map(x=>+x.toFixed(4)));
const out={joints:Object.fromEntries(J.map(j=>[j.getName(),j.getWorldTranslation()])),names:J.map(j=>j.getName()),v:[],uv:[],mat:[],j:[],w:[],n:[]};
for(const p of R.listMeshes()[0].listPrimitives()){const g=k=>p.getAttribute(k),I=p.getIndices().getArray(),mt=R.listMaterials().indexOf(p.getMaterial());
for(const i of I){const v=g('POSITION').getElement(i,[]),jj=g('JOINTS_0').getElement(i,[]),ww=g('WEIGHTS_0').getElement(i,[]);let q=[0,0,0],s=0;jj.forEach((k,a)=>{const m=M[k],w=ww[a];s+=w;for(let r=0;r<3;r++)q[r]+=w*(m[r]*v[0]+m[4+r]*v[1]+m[8+r]*v[2]+m[12+r])});out.v.push(q.map(x=>x/s));out.uv.push(g('TEXCOORD_0').getElement(i,[]));out.mat.push(mt);out.j.push(jj);out.w.push(ww)}}
fs.writeFileSync('src.json',JSON.stringify(out));for(const [k,v] of Object.entries(out.joints))if(!/Finger|Mouth|Eye|Lip|lip|Cheek|brow|Mass|Can|Nose|Tong|Jaw/.test(k))console.log(k,v.map(x=>x.toFixed(3)).join());
