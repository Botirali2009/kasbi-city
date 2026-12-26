// Car GLB pipeline used for public/models: node car-pipeline.mjs <original.glb> <out.glb> <modelId>
// Needs @gltf-transform/core, @gltf-transform/extensions, @gltf-transform/functions and meshoptimizer.
// Originals are in git history (commit 1c3cddf).
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import { weld, simplifyPrimitive, prune, dedup } from '@gltf-transform/functions';
await MeshoptDecoder.ready; await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
const [,, inp, outp, model] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder});
const doc = await io.read(inp);
const KEEP = /paint|primary|glass|light|(^|[^a-z])red|orange|lens|material_3$|material_13$|material_2$|material_12$|material_8$/i;
const DROP_MATS = { malibu19: [/^yellow1$/], malibu13: [/^gold$/], onix: [/^onix_90_4\.1$/] }[model] || [];
const scene = doc.getRoot().listScenes()[0];
const b = getBounds(scene); const ext=[0,1,2].map(i=>b.max[i]-b.min[i]); const L = ext[0]>ext[2]?0:2, W = L===0?2:0;
const c=[0,1,2].map(i=>(b.min[i]+b.max[i])/2);
let removedTris=0, before=0, after=0; const removedLog=[];
await doc.transform(weld({ tolerance: 0.00005 }));
scene.traverse((node)=>{
  const mesh=node.getMesh(); if(!mesh) return;
  const M=node.getWorldMatrix();
  for (const p of mesh.listPrimitives()) {
    const mname=p.getMaterial()?.getName()||'';
    if (DROP_MATS.some(r=>r.test(mname))) { const n=p.getIndices()?.getCount()/3||0; removedTris+=n; removedLog.push(`drop ${mname} ${n}`); p.dispose(); continue; }
    const pos=p.getAttribute('POSITION'); const idx=p.getIndices(); if(!idx) continue;
    const n=pos.getCount(); const P=new Float32Array(n*3); const t=[0,0,0];
    for(let i=0;i<n;i++){ pos.getElement(i,t); const [x,y,z]=t;
      P[i*3]=M[0]*x+M[4]*y+M[8]*z+M[12]; P[i*3+1]=M[1]*x+M[5]*y+M[9]*z+M[13]; P[i*3+2]=M[2]*x+M[6]*y+M[10]*z+M[14]; }
    const key=new Map(); const rep=new Int32Array(n);
    for(let i=0;i<n;i++){ const k=Math.round(P[i*3]/ext[L]*20000)+','+Math.round(P[i*3+1]/ext[L]*20000)+','+Math.round(P[i*3+2]/ext[L]*20000); if(!key.has(k)) key.set(k,i); rep[i]=key.get(k); }
    const par=new Int32Array(n).map((_,i)=>i); const f=(a)=>{while(par[a]!==a){par[a]=par[par[a]];a=par[a];}return a;};
    const I=idx.getArray(); for(let i=0;i<I.length;i+=3){ const a=f(rep[I[i]]); par[f(rep[I[i+1]])]=a; par[f(rep[I[i+2]])]=a; }
    const comps=new Map();
    for(let i=0;i<I.length;i+=3){ const r=f(rep[I[i]]); let C=comps.get(r); if(!C){C={tris:[],min:[1e9,1e9,1e9],max:[-1e9,-1e9,-1e9]};comps.set(r,C);} C.tris.push(i);
      for(let k=0;k<3;k++){const v=I[i+k]; for(let d=0;d<3;d++){const q=P[v*3+d]; if(q<C.min[d])C.min[d]=q; if(q>C.max[d])C.max[d]=q;}} }
    const kill=new Set();
    if (!/paint|primary|glass|(^|[^a-z])red|orange|tire|tyre|rim|wheel|light/i.test(mname)) {
      for (const C of comps.values()) {
        const size=Math.max(...[0,1,2].map(d=>C.max[d]-C.min[d]))/ext[L]; const cen=[0,1,2].map(d=>(C.max[d]+C.min[d])/2);
        const lat=Math.abs(cen[W]-c[W])/ext[W]; const lon=(cen[L]-c[L])/ext[L]; const h=(cen[1]-b.min[1])/ext[1];
        const logo = !(model==='malibu13' && mname==='black') && lat<0.03 && Math.abs(lon)>0.44 && size<0.065 && h>0.3 && h<0.75;
        if (logo) { C.tris.forEach(i=>kill.add(i)); removedLog.push(`logo ${mname} tris ${C.tris.length} lon ${lon.toFixed(2)} h ${h.toFixed(2)}`); }
      }
    }
    if (kill.size) {
      const keep=[]; for(let i=0;i<I.length;i+=3) if(!kill.has(i)) keep.push(I[i],I[i+1],I[i+2]);
      removedTris+=kill.size; idx.setArray(new (I.constructor)(keep));
    }
    const tris=idx.getCount()/3; before+=tris;
    const isWheel=/tire|tyre|rim|wheel|roda|brake|disk/i.test(mname);
    const isPaint=/paint|primary/i.test(mname);
    if (isPaint) { /* body paint stays as authored: any simplification shows up as dents in reflections */ }
    else if (!KEEP.test(mname) && tris>300) {
      simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: isWheel?0.15:0.25, error: isWheel?0.004:0.0012 });
      const t2=(p.getIndices()?.getCount()||0)/3;
      if (t2>6000 && t2>tris*0.3) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: 0.3, error: isWheel?0.008:0.004 });
      const t3=(p.getIndices()?.getCount()||0)/3;
      if (t3>12000) {
        // Many tiny separate pieces (tyre tread blocks, grille slats): only the sloppy simplifier can merge them.
        const pa=p.getAttribute('POSITION'); const nv=pa.getCount(); const pp=new Float32Array(nv*3); const tt=[0,0,0];
        for(let i=0;i<nv;i++){ pa.getElement(i,tt); pp[i*3]=tt[0]; pp[i*3+1]=tt[1]; pp[i*3+2]=tt[2]; }
        const ii=new Uint32Array(p.getIndices().getArray());
        const [res]=MeshoptSimplifier.simplifySloppy(ii, pp, 3, null, Math.floor(ii.length*0.35/3)*3, isWheel?0.004:0.0025);
        if (res.length>0) { const IdxT = nv>65535?Uint32Array:Uint16Array; p.getIndices().setArray(new IdxT(res)); }
      }
    }
    after+=(p.getIndices()?.getCount()||0)/3;
  }
});
// ---- Split the four wheels into their own nodes so the game can spin and steer them ----
const WHEELCFG = {
  spark:   { tire: /_tire$/, nose: [0,0,1] },
  onix:    { tire: /^wheel\.1$/, nose: [0,0,-1] },
  cobalt:  { tire: /^roda\.026$/, nose: [0,0,-1] },
  damas:   { tire: /^material_15$/, nose: [-1,0,0] },
  malibu13:{ tire: /^Tire$/, nose: [1,0,0] },
  malibu19:{ tire: /^tyre$/, nose: [0,0,1] },
}[model];
if (WHEELCFG) {
  const worldPos = (node, p) => { const M=node.getWorldMatrix(); const pos=p.getAttribute('POSITION'); const n=pos.getCount(); const P=new Float32Array(n*3); const t=[0,0,0];
    for(let i=0;i<n;i++){ pos.getElement(i,t); P[i*3]=M[0]*t[0]+M[4]*t[1]+M[8]*t[2]+M[12]; P[i*3+1]=M[1]*t[0]+M[5]*t[1]+M[9]*t[2]+M[13]; P[i*3+2]=M[2]*t[0]+M[6]*t[1]+M[10]*t[2]+M[14]; } return P; };
  // 1) wheel centres from the tyre triangles in each quadrant
  const quads = new Map();
  scene.traverse((node)=>{ const mesh=node.getMesh(); if(!mesh) return; for (const p of mesh.listPrimitives()) {
    if (!WHEELCFG.tire.test(p.getMaterial()?.getName()||'')) continue; const P=worldPos(node,p); const I=p.getIndices().getArray();
    for (let i=0;i<I.length;i+=3) { const cy=(P[I[i]*3+1]+P[I[i+1]*3+1]+P[I[i+2]*3+1])/3; if ((cy-b.min[1])/ext[1] > 0.42) continue;
      const cl=(P[I[i]*3+L]+P[I[i+1]*3+L]+P[I[i+2]*3+L])/3, cw=(P[I[i]*3+W]+P[I[i+1]*3+W]+P[I[i+2]*3+W])/3;
      const key=(cl>c[L]?'p':'n')+(cw>c[W]?'p':'n'); let q=quads.get(key); if(!q){q={min:[1e9,1e9,1e9],max:[-1e9,-1e9,-1e9]};quads.set(key,q);}
      for (let k=0;k<3;k++) for (let d=0;d<3;d++){ const v=P[I[i+k]*3+d]; if(v<q.min[d])q.min[d]=v; if(v>q.max[d])q.max[d]=v; } } } });
  const wheels=[...quads.entries()].map(([key,q])=>{ const cen=[0,1,2].map(d=>(q.min[d]+q.max[d])/2); const r=(q.max[1]-q.min[1])/2;
    const front = Math.sign(cen[L]-c[L]) === Math.sign(WHEELCFG.nose[L]);
    return { key, cen, r, wMin:q.min[W], wMax:q.max[W], front, tris:new Map() }; });
  console.log('wheels', wheels.map(w=>`${w.key} front=${w.front} r=${(w.r/ext[L]).toFixed(3)}`).join(' '));
  if (wheels.length===4) {
    // 2) move every non-body triangle that sits inside a wheel's cylinder into that wheel
    const pad = 0.012*ext[W];
    scene.traverse((node)=>{ const mesh=node.getMesh(); if(!mesh) return; for (const p of mesh.listPrimitives()) {
      const mname=p.getMaterial()?.getName()||''; if (/paint|primary|glass/i.test(mname)) continue;
      const P=worldPos(node,p); const idx=p.getIndices(); const I=idx.getArray(); const keep=[];
      for (let i=0;i<I.length;i+=3) { let hit=null;
        for (const w of wheels) { let inside=true; for (let k=0;k<3;k++){ const v=I[i+k]; const dl=P[v*3+L]-w.cen[L], dy=P[v*3+1]-w.cen[1], dw=P[v*3+W];
            if (dl*dl+dy*dy > (w.r*1.03)**2 || dw < w.wMin-pad || dw > w.wMax+pad) { inside=false; break; } } if (inside){hit=w;break;} }
        if (hit) { let arr=hit.tris.get(p); if(!arr){arr={node,list:[]};hit.tris.set(p,arr);} arr.list.push(I[i],I[i+1],I[i+2]); } else keep.push(I[i],I[i+1],I[i+2]); }
      if (keep.length !== I.length) idx.setArray(new (I.constructor)(keep)); } });
    // 3) build one node per wheel (steer pivot at the hub) with a spinning child holding the meshes
    const buf = doc.getRoot().listBuffers()[0];
    const up=[0,1,0], fwd=WHEELCFG.nose; const axis=[up[1]*fwd[2]-up[2]*fwd[1], up[2]*fwd[0]-up[0]*fwd[2], up[0]*fwd[1]-up[1]*fwd[0]];
    for (const w of wheels) {
      const steer = doc.createNode(`kc_wheel_${w.front?'front':'rear'}_${w.key}`).setTranslation(w.cen);
      const spin = doc.createNode(`kc_spin_${w.key}`); steer.addChild(spin);
      steer.setExtras({ kcWheel: true, front: w.front, radius: w.r, axis });
      const wmesh = doc.createMesh(`kc_wheelmesh_${w.key}`); spin.setMesh(wmesh);
      for (const [src, {node, list}] of w.tris) {
        const M=node.getWorldMatrix(); const used=new Map(); const outIdx=[];
        for (const v of list) { if(!used.has(v)) used.set(v, used.size); outIdx.push(used.get(v)); }
        const prim = doc.createPrimitive().setMaterial(src.getMaterial());
        for (const sem of src.listSemantics()) {
          const a=src.getAttribute(sem); const es=a.getElementSize(); const out=new Float32Array(used.size*es); const t=new Array(es).fill(0);
          for (const [v,ni] of used) { a.getElement(v,t);
            if (sem==='POSITION') { const x=M[0]*t[0]+M[4]*t[1]+M[8]*t[2]+M[12]-w.cen[0], y=M[1]*t[0]+M[5]*t[1]+M[9]*t[2]+M[13]-w.cen[1], z=M[2]*t[0]+M[6]*t[1]+M[10]*t[2]+M[14]-w.cen[2]; out.set([x,y,z],ni*3); }
            else if (sem==='NORMAL' || sem==='TANGENT') { let x=M[0]*t[0]+M[4]*t[1]+M[8]*t[2], y=M[1]*t[0]+M[5]*t[1]+M[9]*t[2], z=M[2]*t[0]+M[6]*t[1]+M[10]*t[2]; const l=Math.hypot(x,y,z)||1; const o=[x/l,y/l,z/l]; if(es===4) o.push(t[3]); out.set(o,ni*es); }
            else out.set(t,ni*es); }
          prim.setAttribute(sem, doc.createAccessor().setType(a.getType()).setArray(out).setBuffer(buf));
        }
        prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(outIdx)).setBuffer(buf));
        wmesh.addPrimitive(prim);
      }
      scene.addChild(steer);
      console.log('wheel', w.key, 'prims', w.tris.size, 'tris', [...w.tris.values()].reduce((s,x)=>s+x.list.length/3,0));
    }
  }
}
await doc.transform(prune(), dedup());
await io.write(outp, doc);
console.log(model, 'removed', removedTris, 'tris', Math.round(before),'->',Math.round(after)); console.log(removedLog.join('\n'));
