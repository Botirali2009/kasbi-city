import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions'; import { meshopt, prune, weld } from '@gltf-transform/functions'; import { MeshoptEncoder } from 'meshoptimizer'; import { toKtx2 } from '../ktx2.mjs'; import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
await MeshoptEncoder.ready;const [,,T,O]=process.argv;const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder});
const d=await io.read(T+'/trees.glb');d.createExtension(KHRTextureBasisu).setRequired(true);const tx={};
for(const m of d.getRoot().listMaterials()){const n=m.getName();const f=n==='bark2'?'bark0':n;tx[f]??=d.createTexture(f).setMimeType('image/ktx2').setImage(await toKtx2(T+'/'+f+'.png',{size:512,srgb:true,quality:200}));m.setBaseColorTexture(tx[f])}
await d.transform(prune(),weld(),meshopt({encoder:MeshoptEncoder,level:'medium'}));await io.write(O+'/trees.glb',d);
execFileSync(process.env.BASISU,['-ktx2','-mipmap','-y_flip','-q','230','-file',T+'/far.png','-output_file',O+'/trees-far.ktx2'],{stdio:'pipe'});
