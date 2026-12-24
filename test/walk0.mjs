import { makeSim, run, fallen } from './harness.mjs';
const speed=+process.argv[2]||0, T=+process.argv[3]||8, verbose=process.argv[4]==='v';
const sim=makeSim(); run(sim,1);
let fellAt=null, last=0;
run(sim,T,{onTick:(t,s)=>{ s.brain.input.move.set(0,0,speed); if(!fellAt&&fallen(s)) fellAt=t;
 if(verbose&&t-last>=0.1){last=t; const b=s.brain; console.log(t.toFixed(2),b.mode,'ph',b.phase.toFixed(2),b.legs.map(L=>L.state[1]+(L.touch?'*':' ')+L.force.toFixed(0)).join(' '),'com',b.balance.com.toArray().map(x=>x.toFixed(2)).join(' '),'v',b.balance.vel.toArray().map(x=>x.toFixed(2)).join(' '),'pel',b.pelvis.p.y.toFixed(3),'margin',b.balance.margin.toFixed(3));}
}});
const b=sim.brain; console.log('speed',speed,'fell',fellAt?.toFixed(2)??'no','final z',b.balance.com.z.toFixed(2),'v',b.balance.vel.z.toFixed(2),'mode',b.mode);
