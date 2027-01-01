// each trace: from a real place, the view of the player and the photograph
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const SPOT={clue_photo:[6.65,6.3,4.25],clue_locker:[20.75,-.3,4.25],clue_music:null,clue_chalk:[7.6,3,4.25],clue_phone:[-24.6,-1.0,4.25],clue_ticket:[-65.1,-17.1,4.25],clue_program:[-64.9,6.9,5.11],clue_bell:[-42.3,-33,.75],clue_count:[-51.2,-31,.75],clue_window:[-8.6,15.2,0]};
const ids=(process.argv[2]||Object.keys(SPOT).join()).split(',');const out=process.argv[3];
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:320,height:200}});p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>m.type()==='error'&&console.log('CON',m.text().slice(0,900)));
await p.goto(`http://localhost:4205/?q=low#/ichki-maktab-debug`);
await p.waitForFunction(()=>window.__km?.phase==='ready'&&window.__km.girl,null,{timeout:50000});
await p.setViewportSize({width:640,height:400});
await p.evaluate(()=>{const g=window.__km;g.startInCorridor();cancelAnimationFrame(g.raf);g.loop=()=>{};g.phase='playing';g.stairLoop=()=>{};g.updateRoute=()=>{};g.rooms=['L','Z','O','H','S'];for(let i=0;i<120;i++)g.step(.02)});
for(const id of ids){const r=await p.evaluate(([id,s])=>{const g=window.__km;const t=g.traces.all.find(t=>t.id===id);g.setRoute(t.room);g.force(null);g.traces.found={};g.traces.only(g,id);
 const [x,z,y]=s||[t.at.x+.5,-Math.sign(t.at.z)*.4,4.25];g.debugView(x,y,z);g.eyeY=y;const d=t.at.clone().sub({x,y:y+1.62,z});const yaw=Math.atan2(-d.x,-d.z),pit=Math.atan2(d.y,Math.hypot(d.x,d.z));
 g.torch.intensity=1.5;let n=0;for(;n<60;n++){g.debugView(x,y,z,yaw,pit);g.step(.02)}
 const moved=Math.hypot(g.pos.x-x,g.pos.z-z).toFixed(2);const prompt=g.target?.id;g.applyCamera();g.renderer.render(g.scene,g.camera);const a=g.renderer.domElement.toDataURL('image/jpeg',.9);const calls=g.drawInfo.calls;
 g.act();for(let i=0;i<60;i++){g.debugView(x,y,z,yaw,pit);g.step(.02)}
 return [a,g.traces.found[id],id+' prompt '+prompt+' moved '+moved+' dist '+d.length().toFixed(2)+' calls '+calls+' photo '+(g.traces.found[id]||'').length]},[id,SPOT[id]]);
 console.log(r[2]);fs.writeFileSync(`${out}-${id}-a.jpg`,Buffer.from(r[0].split(',')[1],'base64'));if(r[1])fs.writeFileSync(`${out}-${id}-b.jpg`,Buffer.from(r[1].split(',')[1],'base64'))}
await b.close();
