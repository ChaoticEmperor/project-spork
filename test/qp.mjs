import { makeSim, Vector3 } from './harness.mjs';
import { Muscles } from '../src/muscles.js';
const sim=makeSim(); const m=sim.muscles; m.com.set(0,1,0);
const cs=()=>{const a=[];for(const [cx,cz] of [[0.1,0],[-0.3,0.05]])for(const [x,z] of [[-1,-1],[1,-1],[-1,1],[1,1]])a.push({p:new Vector3(cx+x*0.045,0,cz+0.065+z*0.13),f:new Vector3(),load:1,mu:0.75,part:null});return a;};
m.testShare=(F,M,C)=>{m.need.F.copy(F);m.need.M.copy(M);m.contacts=C;m._share();return [...m.got.F.toArray(),...m.got.M.toArray()].map(v=>v.toFixed(1)).join(' ');};
if(m._share){
 console.log(m.testShare(new Vector3(50,740,0),new Vector3(0,0,10),cs()));
 console.log(m.testShare(new Vector3(0,740,300),new Vector3(0,0,0),cs().slice(0,4)));
 console.log(m.testShare(new Vector3(0,740,300),new Vector3(0,0,0),cs().slice(0,4)));
 let C=cs(),t=performance.now(),n=20000;for(let i=0;i<n;i++)m.testShare2?.();
 for(let i=0;i<n;i++){m.need.F.set(50+30*Math.sin(i*0.05),740,40*Math.cos(i*0.03));m.need.M.set(10*Math.sin(i*.02),0,0);m.contacts=C;m._share();} console.log('us per solve',((performance.now()-t)/n*1000).toFixed(1));
}
