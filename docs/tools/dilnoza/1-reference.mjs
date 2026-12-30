import { NodeIO } from '@gltf-transform/core';import { ALL_EXTENSIONS } from '@gltf-transform/extensions';import { mergeDocuments, prune, dedup, unpartition, dequantize, getBounds } from '@gltf-transform/functions';import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
const a=await io.read('npc-anims.glb');for(const an of a.getRoot().listAnimations())if(!['f_idle','f_walk','f_talk'].includes(an.getName())){an.listChannels().forEach(c=>c.dispose());an.listSamplers().forEach(s=>s.dispose());an.dispose()}
const d=await io.read('student_f1.glb');const R=d.getRoot();const by=new Map(R.listNodes().map(n=>[n.getName(),n]));mergeDocuments(d,a);
for(const an of R.listAnimations())for(const c of an.listChannels()){const n=by.get(c.getTargetNode()?.getName());if(n)c.setTargetNode(n);else c.dispose()}
R.listScenes().slice(1).forEach(s=>s.dispose());R.setDefaultScene(R.listScenes()[0]);
await d.transform(prune(),dedup(),dequantize(),unpartition());
for(const e of R.listExtensionsUsed())if(/meshopt|quantiz/i.test(e.extensionName))e.dispose();
await io.write('dilnoza_ref.glb',d);
console.log(R.listExtensionsUsed().map(e=>e.extensionName),R.listAnimations().map(x=>x.getName()+' '+x.listChannels().length),getBounds(R.listScenes()[0]),R.listSkins().map(s=>s.listJoints().length),R.listSkins()[0].listJoints().slice(0,12).map(j=>j.getName()),R.listMaterials().map(m=>m.getName()),R.listTextures().map(t=>t.getMimeType()+t.getSize()));
