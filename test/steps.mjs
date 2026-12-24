import { makeSim, run, fallen, Vector3 } from './harness.mjs';
const speed=+process.argv[2]||1.2, T=+process.argv[3]||6;
const sim=makeSim(); run(sim,0.5); const b=sim.brain; const prev=['stance','stance']; let fell=null;
run(sim,T,{onTick:(t,s)=>{ b.input.move.set(0,0,speed); if(!fell&&fallen(s)){fell=t;console.log('FELL',t.toFixed(2));} if(fell) return;
 b.legs.forEach((L,i)=>{ if(prev[i]==='swing'&&L.state==='stance'){ const o=b.legs[1-i]; const w=b.balance.omega,E=Math.exp(w*b.gait.step),W=0.2+(0.11-0.2)*Math.min(1,b.speed/3);
   const icp=b.balance.icp; const d=new Vector3().copy(L.ankle).sub(icp); const st=new Vector3().copy(L.ankle).sub(o.ankle);
   const cz=L.ankle.clone().sub(b.balance.com);
   console.log(t.toFixed(2),i?'R':'L','stepLen',st.dot(b.fwd).toFixed(2),'width',(st.dot(b.left)*L.side).toFixed(2),'| foot-icp lat',(d.dot(b.left)*L.side).toFixed(3),'want',(W/(1+E)).toFixed(3),'fwd',(d.dot(b.fwd)+0.05).toFixed(3),'want',(-b.speed*b.gait.step/(E-1)).toFixed(3),'| target miss lat',(L.ankle.clone().sub(L.target).dot(b.left)*L.side).toFixed(3),'fwd',L.ankle.clone().sub(L.target).dot(b.fwd).toFixed(3),'| foot-com fwd',cz.dot(b.fwd).toFixed(2),'v',b.balance.vel.dot(b.fwd).toFixed(2),'vlat',b.balance.vel.dot(b.left).toFixed(2),'s',(b.phase%0.5).toFixed(2),'pelY',b.pelvis.p.y.toFixed(3)); }
   prev[i]=L.state; });
}});
console.log('end z',b.balance.com.z.toFixed(2),'x',b.balance.com.x.toFixed(2));
