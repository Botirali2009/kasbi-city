import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:320,height:200}});p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto(`http://localhost:4205/?q=low#/ichki-maktab-debug`);
await p.waitForFunction(()=>window.__km?.phase==='ready'&&window.__km.things.bag,null,{timeout:40000});
console.log(await p.evaluate(()=>{const g=window.__km;g.startInCorridor();cancelAnimationFrame(g.raf);g.loop=()=>{};g.phase='playing';g.stairLoop=()=>{};g.audio.play=()=>{};g.setRoute('Z');
 g.force(null);
 // everything in the library that can be seen: where it stands, shown or not, its material and colour, instance matrices, lights, collisions
 const hash=a=>{let h=0;for(let i=0;i<a.length;i++)h=(h*31+Math.round(a[i]*1e4))|0;return h};
 const snap=()=>{const o={};const L=g.library;let n=0;const walk=(root,tag)=>root.traverse(m=>{const M=m.material&&!Array.isArray(m.material)?m.material:null;m.updateMatrixWorld();o[tag+(n++)+(m.name||m.type)]=[m.visible||m===root,hash(m.matrixWorld.elements),M?.uuid,M?.map?.uuid,M?.color?.getHex(),M?.emissiveIntensity,m.isInstancedMesh?hash(m.instanceMatrix.array)+','+m.count:'' ,m.instanceColor&&hash(m.instanceColor.array)].join('|')});
  walk(g.hall.group,'s');walk(g.school.shell.zoneTargets.assemblyHall,'b');g.scene.traverse(m=>{if(/furn-leftwing-f2/.test(m.name))walk(m,'f')});
  o.clock=g.clocks.hallStopped;o.extra=g.extra.children.length;o.lights=hash(g.school.night.room.value.flatMap(v=>[v.x,v.y,v.z]));o.col=JSON.stringify(g.school.walker.blockers)+g.school.walker.off.size;o.free=g.school.loose.group?.children.length;return o};
 // the first force builds the loose pieces
 const base=snap();const out=[];
 for(const id of 'z_red_balloon z_balloons_down z_banner_letter z_chair_back z_extra_chair z_chair_gone z_curtain_sway z_mic_breath z_screen_on z_spotlight z_garland_cut z_flag_side z_clock_1045 z_confetti z_list_blank z_applause z_tape_down z_bouquet z_extra_door'.split(' ')){g.force(id);if(id==='z_curtain_sway')g.step(.6);if(id==='z_screen_on'){g.debugView(-55,4.25,0,0,0);for(let i=0;i<200;i++)g.step(1/60)};const d=x=>Object.keys({...base,...x}).filter(k=>base[k]!==x[k]);const on=d(snap());g.force(null);const off=d(snap());out.push(id.padEnd(18)+' changed '+on.length+' left '+off.length+' '+off.slice(0,3))}
 let n={};g.audio.play=(s)=>{n[s]=(n[s]||0)+1};const run=(id,x,z)=>{n={};g.force(id);g.debugView(x,4.25,z,0,0);for(let i=0;i<450;i++)g.step(1/30);return JSON.stringify(n)};
 const L=[];g.audio.play=(n)=>L.push(tt.toFixed(2)+' '+n);let tt=0,pv=null;g.force('z_screen_on');g.debugView(-20,4.25,0,0,0);for(let i=0;i<300;i++)g.step(1/60);L.push('corridor lit '+g.hall.screen.visible);g.debugView(-55,4.25,0,0,0);for(let i=0;i<900;i++){tt+=1/60;g.step(1/60);const v=g.hall.screen.visible?g.hall.screen.material.emissiveIntensity.toFixed(2):'0';if(v!==pv)L.push(tt.toFixed(2)+' screen '+(pv=v))}
 return L.join('; ')+'\n'+out.join('\n')+'\nbreath corridor '+run('z_mic_breath',-20,0)+' hall '+run('z_mic_breath',-57.4,0)+'\napplause corridor '+run('z_applause',-20,0)+' hall '+run('z_applause',-57.4,2)}));
await b.close();
