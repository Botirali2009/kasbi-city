// how many traces can be met by someone who looks everywhere, and by someone who finds 7 in 10
globalThis.document={fonts:{load:async()=>0}};const {pickChange,routeFor}=await import('./an2.mjs');
const g={yard:{cats:[1,1]},canteen:{ready:true},things:{desk:1,globe:1,bag:1}};const R={L:['t'],Z:['p'],O:['b','c'],H:['w'],S:[]};
for(const [ok,eye] of [[1,1],[1,.7],[.85,1],[.85,.7],[.85,.5]]){let sum=0,full=0,N=4000,min=10;for(let r=0;r<N;r++){let seen=[],count=0,plain=1,cur=null,n=0,rooms=[],found=new Set(),here=[];const K=['1','2','3','4','5'];while(count<20&&n++<300){
 for(const t of here)if(Math.random()<eye)found.add(t);
 if(cur&&!seen.includes(cur.id))seen.push(cur.id);const good=Math.random()<ok;if(good)count++;else count=count>=14?14:count>=7?7:0;if(count>=20)break;
 const rt=routeFor(count,rooms);const met=rt==='K'||rooms.includes(rt);cur=good&&met?pickChange(seen,count,plain,rt,g):null;plain=cur?0:good?plain+1:1;
 here=[];if(!cur&&count>0){here=rt==='K'?[]:R[rt].filter(t=>!found.has(t));const k=K.filter(t=>!found.has(t));if(k.length)here.push(k[Math.floor(Math.random()*k.length)])}
 if(rt!=='K'&&!rooms.includes(rt))rooms.push(rt)}sum+=found.size;min=Math.min(min,found.size);if(found.size>=8)full++}
console.log('correct',ok,'eye',eye,'mean',(sum/N).toFixed(1),'8+',(full/N*100).toFixed(0)+'%','min',min)}
