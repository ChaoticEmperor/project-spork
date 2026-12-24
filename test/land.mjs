import { makeSim, run, Vector3 } from './harness.mjs';
const speed=+process.argv[2]||1.2, T=+process.argv[3]||4;
const sim=makeSim(); run(sim,0.5); const b=sim.brain; const go=()=>b.input.move.set(0,0,speed); let prev=['stance','stance'];
const rel=(v)=>v.clone().sub(b.balance.icp).dot(b.fwd).toFixed(3);
let hist=[];
run(sim,T,{onTick:(t)=>{ go(); b.legs.forEach((L,i)=>{ if(L.state==='swing') hist.push(t.toFixed(3)+' s '+L.s.toFixed(2)+' swapIn '+b.swapIn.toFixed(3)+' icp '+b.balance.icp.z.toFixed(3)+' want '+b.want.z.toFixed(3)+' raw '+(b.debug.raw?.z??0).toFixed(3)+' tgt '+L.target.z.toFixed(3)+' path '+L.path.p.z.toFixed(3)+' v '+L.path.v.z.toFixed(2)+' ank '+L.ankle.z.toFixed(3)+' y '+L.ankle.y.toFixed(3)+' ypath '+L.path.p.y.toFixed(3)+' force '+L.force.toFixed(0)+' knee '+(L.shin.angle??0).toFixed(2)+'→'+L.ik.knee.toFixed(2));
  if(prev[i]==='swing'&&L.state!=='swing'){ console.log('--- land',i?'R':'L'); console.log(hist.filter((_,k)=>k%6===0||k>hist.length-4).slice(-9).join('\n')); hist=[]; } prev[i]=L.state; });
}});
