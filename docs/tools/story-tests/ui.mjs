import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [,,W,H,t,n,what]=process.argv;
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const c=await b.newContext({viewport:{width:+W,height:+H},hasTouch:t==='1',isMobile:t==='1'});const p=await c.newPage();p.on('pageerror',e=>console.log('ERR',e.message));
p.setDefaultTimeout(8000);const shot=k=>p.screenshot({path:`gy/${n}-${k}.png`,timeout:40000});
if(what==='home'){
 await p.goto('http://localhost:4205/#/ichki-maktab');await p.waitForTimeout(2500);await shot('home');
 await p.getByText('Sozlamalar').click();await p.waitForTimeout(1000);await shot('set');
 await p.getByLabel('Orqaga').click();
 await p.evaluate(()=>{localStorage.setItem(Object.keys(localStorage).find(k=>/maktab|story_save/.test(k))??'x','')});
 await p.evaluate(k=>localStorage.setItem(k,JSON.stringify({checkpoint:14,seen:[],told:[0],mistakes:1,seconds:900,rooms:['L','Z'],photos:{}})),process.env.KEY);
 await p.reload();await p.waitForTimeout(2500);await shot('saved');
 console.log(n,await p.evaluate(()=>[...document.querySelectorAll('.st *')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&!e.closest('.st-bg,.st-bell,.st-dust')&&(r.right>innerWidth+1||r.bottom>innerHeight+1||r.left<-1)}).map(e=>e.className||e.tagName).join()||'no overflow'));
}else{
 await p.setViewportSize({width:320,height:200});await p.goto('http://localhost:4205/?q=low#/ichki-maktab-debug');
 await p.waitForFunction(()=>window.__km?.phase==='ready'&&window.__km.player,null,{timeout:60000});await p.setViewportSize({width:+W,height:+H});
 await p.evaluate(()=>{const g=window.__km;window.__km.cb.onPhotos;g.requestLock=()=>{};cancelAnimationFrame(g.raf);g.loop=()=>{};g.stairLoop=()=>{};
  g.startInCorridor(7);g.updateRoute=()=>{};for(let i=0;i<20;i++)g.step(.02);g.debugView(14,4.25,0,Math.PI/2,-.03);g.eyeY=4.25;g.lines=[];g.nextLine();g.timers=[];g.ring([{who:'friend',via:'phone',text:'Hali ham maktabdamisan? Bitta sumkani olib chiqish shuncha vaqt oladimi?'}]);for(let i=0;i<80;i++)g.step(.02);g.renderer.render(g.scene,g.camera)});
 await p.waitForTimeout(500);await shot('ring');
 await p.evaluate(()=>{const g=window.__km;g.answer();for(let i=0;i<90;i++)g.step(.02);g.renderer.render(g.scene,g.camera)});await p.waitForTimeout(700);await shot('call');
 const px='data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACwAAAAAAQABAAACAkQBADs=',ph={clue_ticket:px,clue_window:px,clue_phone:px};await p.evaluate(ph=>{window.__km.cb.onPhotos(ph,null);window.__km.applySettings({volume:90,look:50,light:+(location.search.match(/l=(\d+)/)?.[1]??50)});window.__km.pause()},ph);await p.waitForTimeout(700);await shot('pause');await p.locator('.st-few button').first().click();await p.waitForTimeout(500);await p.getByLabel('Orqaga').click();await p.waitForTimeout(300);console.log(n,'album and back',await p.locator('.st-few').count());await p.evaluate(()=>{const g=window.__km;g.setPhone(null);g.raise=0;const px=l=>{g.applySettings({volume:90,look:50,light:l});g.renderer.render(g.scene,g.camera);const c=document.createElement('canvas');c.width=c.height=32;const x=c.getContext('2d');x.drawImage(g.renderer.domElement,0,0,32,32);return Math.round(x.getImageData(0,0,32,32).data.reduce((a,b)=>a+b)/4096)};return [0,50,100].map(px)}).then(r=>console.log(n,'light 0/50/100',r.join()));
}
await b.close();
