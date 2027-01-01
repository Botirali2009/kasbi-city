import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:320,height:180}});p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto(`http://localhost:4205/?q=low#/ichki-maktab-debug`);
await p.waitForFunction(()=>window.__km?.phase==='ready'&&window.__km.things.bag,null,{timeout:50000});
console.log(await p.evaluate(()=>{const g=window.__km;const log=[];g.startInCorridor();cancelAnimationFrame(g.raf);g.loop=()=>{};g.renderer.render=()=>{};g.school.cull=()=>{};
 const said=new Set();const go=(x,z,max=16)=>{let t=0;while(Math.hypot(g.pos.x-x,g.pos.z-z)>0.25&&t<max){const x0=g.pos.x;g.yaw=Math.atan2(-(x-g.pos.x),-(z-g.pos.z));g.keys.add('KeyW');g.keys.add('ShiftLeft');g.phase='playing';g.step(1/30);t+=1/30;if(g.line)said.add(g.line.text.slice(0,60));if(Math.abs(g.pos.x-x0)>20)return 'WRAP'}return t>=max?`STUCK@${g.pos.x.toFixed(1)},${g.pos.z.toFixed(1)}`:'ok'};
 const at=()=>`[n=${g.count} route=${g.route} rooms=${g.rooms} ch=${g.change?.id??'-'}]`;
 const stairs=()=>[go(-28.5,0),go(-28.5,-6.6),go(28.4,-6.5),go(28.4,-1.2),go(26,0)].join(' ')+at();
 g.hasKey=true;g.locked=false;g.rooms=['L','Z','O','H'];g.count=17;g.mistakes=0;g.setRoute('K');g.force(null);g.debugView(-20,4.25,0,0,0);log.push('K->18: '+stairs());

 const Y=()=>` y=${g.pos.y.toFixed(2)}`;
 const down=()=>[go(0,0,20),go(5.2,-1.2),go(5.2,-6.4),go(2.8,-6.4),go(2.8,0.5)].join(' ')+Y()+at();
 const gym=()=>[go(26,0,20),go(38,0),go(51,0),go(54,0),go(56,-6),go(54,0)].join(' ')+Y()+at();
 const home=()=>[go(51,0),go(38,0),go(28.5,0.5),go(28.5,-2.4),go(28.5,-6.6)].join(' ')+Y()+at()+[go(31.3,-6.5),go(31.3,-1.2),go(26,0)].join(' ')+Y()+at();
 const upmid=()=>[go(51,0),go(26,0,20),go(2.8,0.5,20),go(2.8,-6.4),go(5.2,-6.4),go(5.2,-1.2),go(0,0)].join(' ')+Y()+at();
 const east=()=>[go(26,0),go(28.5,-1.2),go(28.5,-6.5),go(31.3,-6.6),go(31.3,-1.2),go(26,0)].join(' ')+Y()+at();
 log.push('down '+down());log.push('limits front '+go(0,12,4)+' west '+go(-14,0,5)+' east stairs '+[go(0,0.4),go(28.5,0,20),go(28.5,-5,4)]);g.debugView(26,.75,0,0,0);
 log.push('gym '+gym());log.push('inside: bench '+go(65.5,-15,8)+' north '+go(53,-31,12)+' bay '+go(45,-27,8)+' exit '+go(53,-34,6));g.debugView(54,.75,0,0,0);
 log.push('ring '+go(58.9,3.7,6)+go(62,5,6)+Y());g.debugView(54,.75,0,0,0);
 log.push('chess '+[go(51,0),go(48.8,0.3),go(48.8,2.6,5),go(48.6,5.5,5),go(48.8,2.6,5),go(48.8,0,5)]+' other doors '+go(43,3,4));g.debugView(54,.75,0,0,0);
 log.push('fwd '+home());
 const again=(id,end)=>{g.rooms=['L','Z','O','H','S'];g.count=18;g.setRoute('S');g.school.barriers.centralDown.set(false);g.force(id);g.debugView(20,4.25,0,0,0);g.armed=true;g.farX=10;g.below=false;log.push((id||'plain')+' '+down()+' | '+gym());log.push('   '+end())};
 again('g_net_gone',home);again('g_net_gone',()=>upmid()+' | '+east());again(null,home);again(null,()=>upmid()+' | '+east());
 // half way down and back: nothing is judged
 g.rooms=['L','Z','O','H','S'];g.count=18;g.setRoute('S');g.force(null);g.debugView(20,4.25,0,0,0);log.push('turn '+down()+[go(2.8,-6.4),go(5.2,-6.4),go(5.2,-1.2),go(0,0)]+at());
 log.push('said: '+[...said].join(' | '));return log.join('\n')}));
await b.close();
