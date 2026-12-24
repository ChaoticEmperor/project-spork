import { makeSim, run, Vector3 } from './harness.mjs';
const speed=+process.argv[2]||1.2, t0=+process.argv[3]||3.4, T=+process.argv[4]||0.25;
const sim=makeSim(); run(sim,0.5); const b=sim.brain,m=sim.muscles; let last=-1; const go=()=>b.input.move.set(0,0,speed);
run(sim,t0-0.5,{onTick:go});
run(sim,T,{onTick:(t)=>{ go(); if(t-last<0.02) return; last=t;
 const out=[]; let tot=0; for(const p of sim.rig.parts){const A=m.acc[p.i]; const f=A.lin.clone().multiplyScalar(p.mass); const M=p.p.clone().sub(b.balance.com).cross(f).x; const I=p.inertia.x*A.ang.x; tot+=M+I; if(Math.abs(M)+Math.abs(I)>4) out.push(p.name+' a='+A.lin.z.toFixed(1)+' α='+A.ang.x.toFixed(0)+' M='+(M+I).toFixed(0));}
 console.log(t.toFixed(2),b.legs.map(L=>L.state==='stance'?'S':'-').join(''),'tot',tot.toFixed(0),'need',m.need.M.x.toFixed(0),'|',out.join(' | '));
}});
