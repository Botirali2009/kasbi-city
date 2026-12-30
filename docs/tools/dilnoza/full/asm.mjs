import { NodeIO } from '@gltf-transform/core';import { ALL_EXTENSIONS } from '@gltf-transform/extensions';import { mergeDocuments,prune,unpartition } from '@gltf-transform/functions';import fs from 'fs';import * as T from 'three';
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);const d=await io.read('dilnoza_ref.glb');const m=await io.read('full2.glb');const R=d.getRoot(),rig=JSON.parse(fs.readFileSync('rig.json'));
const sk=R.listSkins()[0],J=sk.listJoints(),B=new Map(J.map(j=>[j.getName(),new T.Matrix4().fromArray(rig.bind[j.getName()])]));
const oldP=new T.Vector3().setFromMatrixPosition(new T.Matrix4().fromArray(J.find(j=>j.getName()==='Bip01_Pelvis').getWorldMatrix()));
const root=J.find(j=>j.getName()==='Bip01_Pelvis').getParentNode();{const pw=new T.Matrix4().fromArray(root.getParentNode()?.getWorldMatrix?.()??new T.Matrix4().elements);root.setTranslation(new T.Vector3().setFromMatrixPosition(B.get('Bip01_Pelvis')).applyMatrix4(pw.invert()).toArray())}
const par=J.map(j=>{const p=j.getParentNode();return [j,p,new T.Matrix4().fromArray(p.getWorldMatrix())]});
for(const [j,p,pw] of par){const M=B.get(p.getName())??pw;const v=new T.Vector3().setFromMatrixPosition(B.get(j.getName())).applyMatrix4(M.clone().invert());j.setTranslation(v.toArray())}
sk.getInverseBindMatrices().setArray(new Float32Array(J.flatMap(j=>B.get(j.getName()).clone().invert().elements)));
// the root path was recorded for longer legs
const newP=new T.Vector3().setFromMatrixPosition(B.get('Bip01_Pelvis'));const ank=.078,k=(.870-ank)/(.923-.100);
const done=new Set();for(const a of R.listAnimations())for(const c of a.listChannels()){if(c.getTargetPath()!=='translation')continue;const n=c.getTargetNode(),pw=new T.Matrix4().fromArray(n.getParentNode().getWorldMatrix()),inv=pw.clone().invert(),o=c.getSampler().getOutput();if(done.has(o))continue;done.add(o);for(let i=0;i<o.getCount();i++){const v=new T.Vector3().fromArray(o.getElement(i,[])).applyMatrix4(pw);v.set(v.x*k,ank+(v.y-.100)*k,v.z*k+Number(process.env.DZ??0));o.setElement(i,v.applyMatrix4(inv).toArray())}console.log(a.getName(),n.getName())}
// eyes: calmer, so she looks ahead and not aside
for(const a of R.listAnimations())for(const c of a.listChannels()){const n=c.getTargetNode();if(!/Bip01_[LR]Eye$/.test(n.getName())||c.getTargetPath()!=='rotation')continue;const b=new T.Quaternion().fromArray(n.getRotation()),o=c.getSampler().getOutput();if(done.has(o))continue;done.add(o);for(let i=0;i<o.getCount();i++)o.setElement(i,b.clone().slerp(new T.Quaternion().fromArray(o.getElement(i,[])),.35).toArray())}
// arms a little further from the wide skirt
for(const a of R.listAnimations())for(const c of a.listChannels()){const m=/Bip01_([LR])_UpperArm$/.exec(c.getTargetNode().getName());if(!m||c.getTargetPath()!=='rotation')continue;const w=a.getName()==='f_walk'?3:7;const q=new T.Quaternion();new T.Matrix4().fromArray(c.getTargetNode().getParentNode().getWorldMatrix()).decompose(new T.Vector3(),q,new T.Vector3());const r=q.clone().invert().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),(m[1]==='L'?1:-1)*w*Math.PI/180)).multiply(q),o=c.getSampler().getOutput();for(let i=0;i<o.getCount();i++)o.setElement(i,r.clone().multiply(new T.Quaternion().fromArray(o.getElement(i,[]))).normalize().toArray())}
const rootT=R.listAnimations()[0].listChannels().find(c=>c.getTargetPath()==='translation').getTargetNode().getTranslation();
// upright posture: her chest and neck leaned forward and the knees stayed bent
{const X=new T.Vector3(1,0,0),deg=Math.PI/180,wq=n=>{const q=new T.Quaternion();new T.Matrix4().fromArray(n.getWorldMatrix()).decompose(new T.Vector3(),q,new T.Vector3());return q},byN=n=>J.find(j=>j.getName()==='Bip01_'+n);
const bind=new Map(J.map(j=>[j,new T.Quaternion().fromArray(j.getRotation())])),PQ=new Map(J.map(j=>[j,wq(j.getParentNode())])),rest=new Map(J.map(j=>[j,[j.getRotation(),j.getTranslation()]]));
const turn=(j,a)=>{const q=PQ.get(j);return q.clone().invert().multiply(new T.Quaternion().setFromAxisAngle(X,a)).multiply(q)};
const low=()=>Math.min(...['L','R'].flatMap(s=>[['Foot',.078],['Toe0',.014]].map(([n,h])=>byN(s+'_'+n).getWorldTranslation()[1]-h)));
for(const a of R.listAnimations()){const w=a.getName()==='f_walk',ch=n=>a.listChannels().find(c=>c.getTargetNode()===byN(n)&&c.getTargetPath()==='rotation')?.getSampler();
const add=(n,fn)=>{const c=ch(n);if(!c)return console.log('no track',a.getName(),n);const o=c.getOutput().clone(),t=c.getInput();c.setOutput(o);const j=byN(n);for(let i=0;i<o.getCount();i++)o.setElement(i,turn(j,fn(t.getScalar(i))).multiply(new T.Quaternion().fromArray(o.getElement(i,[]))).normalize().toArray())};
const D=w?{Spine:-1.5,Spine1:-5,Spine2:-3,Neck:-1,Head:9,L_UpperArm:3,R_UpperArm:3}:{Spine:-1.5,Spine1:-3.5,Spine2:-2,Neck:-2,Head:6,L_UpperArm:4,R_UpperArm:4};
for(const [n,v] of Object.entries(D))add(n,()=>v*deg);
for(const s of['L','R']){const c=ch(s+'_Calf'),b=bind.get(byN(s+'_Calf')),o=c.getOutput().clone(),t=c.getInput(),k=w?.28:.5,red=[];c.setOutput(o);for(let i=0;i<o.getCount();i++){const q=new T.Quaternion().fromArray(o.getElement(i,[]));red.push(q.angleTo(b)*k);o.setElement(i,q.slerp(b,k).toArray())}
const at=x=>{let i=0;while(i<red.length-1&&t.getScalar(i+1)<=x)i++;const j=Math.min(i+1,red.length-1),u=j>i?(x-t.getScalar(i))/(t.getScalar(j)-t.getScalar(i)):0;return red[i]+(red[j]-red[i])*Math.min(1,Math.max(0,u))};add(s+'_Thigh',x=>at(x)/2);add(s+'_Foot',x=>at(x)/2)}
// keep the soles on the floor after straightening the legs
const rc=a.listChannels().find(c=>c.getTargetPath()==='translation'),ro=rc.getSampler().getOutput().clone(),rt=rc.getSampler().getInput(),rn=rc.getTargetNode();rc.getSampler().setOutput(ro);const pw=new T.Matrix4().fromArray(rn.getParentNode().getWorldMatrix()),inv=pw.clone().invert(),dy=[];
for(let i=0;i<ro.getCount();i++){const x=rt.getScalar(i);for(const c of a.listChannels()){const sp=c.getSampler(),o=sp.getOutput(),t=sp.getInput();let k=0;while(k<o.getCount()-1&&t.getScalar(k+1)<=x+1e-4)k++;c.getTargetPath()==='rotation'?c.getTargetNode().setRotation(o.getElement(k,[])):c.getTargetPath()==='translation'&&c.getTargetNode().setTranslation(o.getElement(k,[]))}dy.push(low())}
const n=dy.length,sd=dy.map((_,i)=>{let q=0,m=0;for(let e=-2;e<=2;e++){const z=w?(i+e+n-1)%(n-1):Math.min(n-1,Math.max(0,i+e));q+=dy[z];m++}return q/m});console.log(a.getName(),'sole',Math.min(...dy).toFixed(4),Math.max(...dy).toFixed(4));
for(let i=0;i<n;i++){const v=new T.Vector3().fromArray(ro.getElement(i,[])).applyMatrix4(pw);v.y-=sd[i];ro.setElement(i,v.applyMatrix4(inv).toArray())}
for(const [j,[r,t]] of rest){j.setRotation(r);j.setTranslation(t)}rn.setTranslation(rootT)}}
const holder=R.listNodes().find(n=>n.getMesh());holder.getMesh().dispose();
mergeDocuments(d,m);const parts=R.listNodes().filter(n=>n!==holder&&n.getMesh()&&n.getName()!=='teeth');const buf=R.listBuffers()[0],mesh=d.createMesh('dilnoza');
for(const n of parts){const p=n.getMesh().listPrimitives()[0],w=rig.parts[n.getName()];if(!w)throw n.getName();const q=p.clone();q.setAttribute('JOINTS_0',d.createAccessor().setType('VEC4').setArray(new Uint8Array(w.j)).setBuffer(buf)).setAttribute('WEIGHTS_0',d.createAccessor().setType('VEC4').setArray(new Float32Array(w.w)).setBuffer(buf));q.setName(n.getName());mesh.addPrimitive(q)}
for(const n of parts){n.getMesh().dispose();n.dispose()}R.listNodes().find(n=>n.getName()==='teeth').dispose();holder.setMesh(mesh).setSkin(sk).setMatrix([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
const s0=R.listScenes()[0];for(const s of R.listScenes())if(s!==s0)s.dispose();R.setDefaultScene(s0);
await d.transform(prune({keepLeaves:true}),unpartition());await io.write('dil.glb',d);console.log('done');
