import { NodeIO } from '@gltf-transform/core';import { ALL_EXTENSIONS,EXTTextureWebP } from '@gltf-transform/extensions';import { joinPrimitives,meshopt,prune,weld,dedup,resample } from '@gltf-transform/functions';import { MeshoptEncoder } from 'meshoptimizer';import sharp from 'sharp';import fs from 'fs';
await MeshoptEncoder.ready;const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder});
const d=await io.read('dil.glb'),R=d.getRoot(),buf=R.listBuffers()[0];
for(const e of R.listExtensionsUsed())if(e.extensionName==='KHR_materials_specular')e.dispose();
for(const a of R.listAnimations())a.setName({f_idle:'Idle',f_walk:'Walk',f_talk:'Talk'}[a.getName()]);
const mesh=R.listMeshes().find(m=>m.getName()==='dilnoza');
for(const m of R.listMaterials()){const n=/skin/.test(m.getName())?'skin':/eye/.test(m.getName())?'eyes':/brow/.test(m.getName())?'brows':/hair/.test(m.getName())?'hair':/knit/.test(m.getName())?'knit':'cloth';m.setName(n)}
for(const p of mesh.listPrimitives()){p.setAttribute('TANGENT',null);if(p.getMaterial().getName()==='hair'&&!p.getAttribute('COLOR_0'))p.setAttribute('COLOR_0',d.createAccessor().setType('VEC4').setNormalized(true).setArray(new Uint8Array(p.getAttribute('POSITION').getCount()*4).fill(255)).setBuffer(buf))}
const by=Map.groupBy(mesh.listPrimitives(),p=>p.getMaterial().getName());
for(const l of by.values()){if(l.length<2)continue;for(const p of l){p.setMaterial(l[0].getMaterial());p.getIndices().setArray(new Uint32Array(p.getIndices().getArray()))}const o=joinPrimitives(l);l.forEach(p=>mesh.removePrimitive(p));mesh.addPrimitive(o)}
const S={skinC:[2048,88],skinN:[1024,82],skinR:[512,75],eyeC:[512,88],eyeN:[256,75],eyeR:[256,75],browsC:[1024,90],hairC:[1024,86],hairN:[1024,76],hairR:[512,70],knitC:[1024,82],knitN:[1024,78],knitR:[512,70],clothC:[1024,86],clothN:[1024,80],clothR:[512,72]};
d.createExtension(EXTTextureWebP).setRequired(true);
for(const t of R.listTextures()){const [s,q]=S[t.getName()];t.setImage(await sharp(t.getImage()).resize(s,t.getName()==='browsC'?256:s,{kernel:'lanczos3'}).webp({quality:q,alphaQuality:92,effort:6}).toBuffer()).setMimeType('image/webp').setURI('')}
await d.transform(dedup(),resample(),weld(),prune({keepLeaves:true}),meshopt({encoder:MeshoptEncoder,level:'medium'}));
await io.write('dilnoza.glb',d);console.log((fs.statSync('dilnoza.glb').size/1024|0)+'KB',mesh.listPrimitives().map(p=>p.getMaterial().getName()+':'+p.getIndices().getCount()/3).join(' '));for(const t of R.listTextures())console.log(t.getName(),t.getImage().length>>10);
