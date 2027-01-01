import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:320,height:200}});p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto(`http://localhost:4205/?q=low#/ichki-maktab-debug`);
await p.waitForFunction(()=>window.__km?.phase==='ready'&&window.__km.things.bag,null,{timeout:40000});
console.log(await p.evaluate(()=>{const g=window.__km;g.startInCorridor();cancelAnimationFrame(g.raf);g.loop=()=>{};g.phase='playing';g.stairLoop=()=>{};g.audio.play=()=>{};g.setRoute('L');
 g.force(null);
 // everything in the library that can be seen: where it stands, shown or not, its material and colour, instance matrices, lights, collisions
 const hash=a=>{let h=0;for(let i=0;i<a.length;i++)h=(h*31+Math.round(a[i]*1e4))|0;return h};
 const snap=()=>{const o={};const L=g.library;let n=0;const walk=(root,tag)=>root.traverse(m=>{const M=m.material&&!Array.isArray(m.material)?m.material:null;m.updateMatrixWorld();o[tag+(n++)+(m.name||m.type)]=[m.visible||m===root,hash(m.matrixWorld.elements),M?.uuid,M?.map?.uuid,M?.color?.getHex(),M?.emissiveIntensity,m.isInstancedMesh?hash(m.instanceMatrix.array)+','+m.count:'' ,m.instanceColor?.uuid].join('|')});
  walk(L.group,'s');walk(g.school.shell.zoneTargets.library,'b');g.scene.traverse(m=>{if(/furn-leftwing-f2/.test(m.name))walk(m,'f')});
  o.clock=g.clocks.library.visible;o.extra=g.extra.children.length;o.lights=hash(g.school.night.room.value.flatMap(v=>[v.x,v.y,v.z]));o.col=JSON.stringify(g.school.walker.blockers)+g.school.walker.off.size;o.free=g.school.loose.group?.children.length;return o};
 // the first force builds the loose pieces
 const base=snap();const out=[];
 for(const id of 'l_spines_in l_globe_spin l_lamp_on l_lamps_out l_book_floor l_chairs_out l_kiosk_on l_portraits_swap l_portrait_gone l_sign_talk l_stamp_fresh l_shelf_gap l_cart_moved l_page_turn l_clock_gone l_title_meta l_ladder_moved l_cart_book'.split(' ')){g.force(id);if(id==='l_globe_spin')g.step(.6);const d=x=>Object.keys({...base,...x}).filter(k=>base[k]!==x[k]);const on=d(snap());g.force(null);const off=d(snap());out.push(id.padEnd(18)+' changed '+on.length+' left '+off.length+' '+off.slice(0,3))}
 // does the page really sound, and only inside
 let n=0;g.audio.play=(s)=>{if(s==='page')n++};g.force('l_page_turn');g.debugView(-20,4.25,0,0,0);for(let i=0;i<300;i++)g.step(1/30);const outN=n;g.debugView(-53,4.25,-17,0,0);for(let i=0;i<450;i++)g.step(1/30);
 return out.join('\n')+`\npage sounds: corridor ${outN}, library in 15 s ${n-outN}`}));
await b.close();
