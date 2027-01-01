// on foot to every trace, as a player goes; then the rules
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:320,height:200}});p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto(`http://localhost:4205/?q=low#/ichki-maktab-debug`);
await p.waitForFunction(()=>window.__km?.phase==='ready'&&window.__km.girl,null,{timeout:50000});
console.log(await p.evaluate(()=>{const g=window.__km;const o=[];g.startInCorridor();cancelAnimationFrame(g.raf);g.loop=()=>{};g.phase='playing';const real=g.stairLoop.bind(g);g.stairLoop=()=>{};g.audio.play=()=>{};g.updateRoute=()=>{};g.updateBarriers=()=>{};const R=g.renderer.render.bind(g.renderer);g.school.cull=()=>{};g.renderer.render=()=>{};
const go=(pts)=>{for(const [x,z] of pts){let n=0;g.keys.add('KeyW');while(Math.hypot(g.pos.x-x,g.pos.z-z)>.18&&n++<1400){g.yaw=Math.atan2(g.pos.x-x,g.pos.z-z);g.pitch=0;g.step(.03)}g.keys.clear();if(n>1390)return 'STUCK at '+g.pos.toArray().map(v=>v.toFixed(2))+' for '+[x,z]}return 'ok'};
const look=(t)=>{let hit=null;for(let i=0;i<120;i++){const d=t.at.clone().sub(g.camera.position);g.yaw=Math.atan2(-d.x,-d.z);g.pitch=Math.atan2(d.y,Math.hypot(d.x,d.z));g.step(.02);if(g.target){hit=g.target.id;if(i>20)break}}return hit};
const T=(id,route,start,pts)=>{g.traces.found={};g.setRoute(route);g.force(null);g.traces.only(g,id);const t=g.traces.all.find(t=>t.id===id);g.debugView(...start,0);g.eyeY=start[1];g.vy=0;const w=go(pts);const h=look(t);g.act();for(let i=0;i<80;i++)g.step(.02);o.push(id.padEnd(13)+w+' prompt '+h+' taken '+(id in g.traces.found)+' at '+g.pos.toArray().map(v=>v.toFixed(2)));return t};
T('clue_photo','K',[7.1,4.25,0],[[7.1,2.3],[6.9,4.9],[6.6,5.5],[6.55,6.4]]);o.push('  and out '+go([[6.55,5.4],[6.9,4.7],[7.1,2.4],[7.1,0]]));
T('clue_chalk','K',[7.1,4.25,0],[[7.1,2.4],[7.6,3.6]]);
T('clue_locker','K',[10,4.25,0],[[20.7,-.2]]);{const rnd=Math.random;Math.random=()=>.5;T('clue_music','K',[0,4.25,0],[[7.7,0]]);Math.random=rnd};T('clue_phone','K',[-10,4.25,0],[[-24.5,-.8]]);
T('clue_ticket','L',[-50,4.25,-16.9],[[-50.4,-16.9],[-54.3,-16.9],[-54.8,-19.8],[-55.6,-20.4],[-64.9,-20.4],[-65.05,-17.4]]);o.push('  and out '+go([[-65,-20.4],[-55.6,-20.4]]));
T('clue_program','Z',[-52,4.25,0],[[-57,2.9],[-64,3.3],[-65.1,3.6],[-65.1,6.7]]);o.push('  and out '+go([[-65.1,3.6],[-57,2.9]]));
T('clue_bell','O',[-45.5,.75,-31],[[-44.5,-33.2],[-42.6,-33.3]]);T('clue_count','O',[-45,.75,-31],[[-47.6,-31],[-48.5,-33.6],[-51.2,-33.3],[-51.3,-31]]);o.push('  and out '+go([[-51.2,-33.3],[-48.5,-33.6],[-47.6,-31],[-46,-28]]));
T('clue_window','H',[0,0,24],[[-4,23.5],[-7.5,18.9],[-9,17]]);
// ---- the rules
g.updateRoute=()=>{};const reset=()=>{g.setRoute('K');g.force(null);g.traces.found={};g.count=5;g.plain=1;g.traces.place(g,'K',true);g.farX=0};
reset();const first=g.traces.shown.join();g.judge(false);o.push('back unseen: '+g.count+' (0) after '+first);
reset();g.traces.noticed=true;g.judge(false);o.push('back with a trace seen: '+g.count+' (5) next '+g.traces.shown);
reset();g.traces.noticed=true;g.judge(true);o.push('forward with a trace: '+g.count+' (6)');
reset();g.force('exit_gone');g.change=g.change||null;
// every room on its first visit
for(const r of ['L','Z','O','H']){g.traces.found={};g.traces.place(g,r,true);o.push(r+': '+g.traces.shown.join(' '))}
g.traces.place(g,'K',false);o.push('changed loop: '+(g.traces.shown.join()||'none'));
// saved and brought back
g.count=8;g.traces.found={clue_bell:'data:x'};g.keep();const s=JSON.parse(localStorage.getItem('kasbi_story_v1'));o.push('saved '+Object.keys(s.photos)+' at '+s.checkpoint);
g.start(false);o.push('resumed '+Object.keys(g.photos)+' shown '+g.traces.shown);g.start(true);o.push('fresh '+Object.keys(g.photos).length+' shown '+g.traces.shown.length);
return o.join('\n')}));await b.close();
