import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:320,height:200}});p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto(`http://localhost:4205/?q=low#/ichki-maktab-debug`);
await p.waitForFunction(()=>window.__km?.phase==='ready'&&window.__km.things.bag&&window.__km.yard.cats,null,{timeout:40000});
console.log(await p.evaluate(()=>{const g=window.__km;g.startInCorridor();cancelAnimationFrame(g.raf);g.loop=()=>{};g.phase='playing';g.stairLoop=()=>{};g.audio.play=()=>{};g.setRoute('H');
 g.force(null);
 // everything in the library that can be seen: where it stands, shown or not, its material and colour, instance matrices, lights, collisions
 const hash=a=>{let h=0;for(let i=0;i<a.length;i++)h=(h*31+Math.round(a[i]*1e4))|0;return h};
 const snap=()=>{const o={};const L=g.library;let n=0;const walk=(root,tag)=>root.traverse(m=>{const M=m.material&&!Array.isArray(m.material)?m.material:null;m.updateMatrixWorld();o[tag+(n++)+(m.name||m.type)]=[m.visible||m===root,hash(m.matrixWorld.elements),M?.uuid,M?.map?.uuid,M?.color?.getHex(),M?.emissiveIntensity,m.isInstancedMesh?hash(m.instanceMatrix.array)+','+m.count:'' ,m.instanceColor&&hash(m.instanceColor.array)].join('|')});
  walk(g.yard.group,'y');walk(g.school.shell.streetYard.group,'s');for(const c of g.school.shell.exterior.treeCells)walk(c.group,'t');for(const f of g.yard.flags)walk(f,'f');o.yard=JSON.stringify(g.school.night.yard.value)+g.school.night.panes.value;o.col=JSON.stringify(g.school.walker.blockers)+g.school.walker.off.size;return o};
 // the first force builds the loose pieces
 const base=snap();const out=[];
 for(const id of 'h_flag_up h_lamp_off h_stage_done h_two_cats h_bench_moved h_windows_lit h_yellow_leaves h_gate_open h_canopy_color h_extra_pole h_tree_gone h_sprinkler'.split(' ')){g.force(id);for(let i=0;i<5;i++)g.change.tick?.(g,.05);const d=x=>Object.keys({...base,...x}).filter(k=>base[k]!==x[k]);const on=d(snap());g.force(null);const off=d(snap());out.push(id.padEnd(18)+' changed '+on.length+' left '+off.length+' '+off.slice(0,3))}
 return out.join('\n')}));
await b.close();
