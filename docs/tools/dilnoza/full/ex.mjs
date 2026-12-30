import { NodeIO } from '@gltf-transform/core';import { ALL_EXTENSIONS } from '@gltf-transform/extensions';import fs from 'fs';
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);const d=await io.read('full2.glb'),o={};
for(const n of d.getRoot().listNodes()){const p=n.getMesh()?.listPrimitives()[0];if(p)o[n.getName()]={v:[...p.getAttribute('POSITION').getArray()],i:[...p.getIndices().getArray()]}}
fs.writeFileSync('fullgeo.json',JSON.stringify(o));
const r=await io.read('dilnoza_ref.glb');const sk=r.getRoot().listSkins()[0];console.log(sk.listJoints().map(j=>j.getName()+':'+j.getWorldTranslation().map(x=>x.toFixed(3))).join('\n'));
const an=r.getRoot().listAnimations();for(const a of an)for(const c of a.listChannels()){const nm=c.getTargetNode().getName();if(/Jaw|Eye|Lip|Lid|Brow/i.test(nm)){const ar=c.getSampler().getOutput();let mx=0;const q0=ar.getElement(0,[]);for(let i=0;i<ar.getCount();i++){const q=ar.getElement(i,[]);const dt=Math.abs(q.reduce((s,x,k)=>s+x*q0[k],0));mx=Math.max(mx,2*Math.acos(Math.min(1,dt))*57.3)}if(mx>1)console.log(a.getName(),nm,mx.toFixed(1))}}
