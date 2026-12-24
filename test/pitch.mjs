import { makeSim, run, Vector3 } from './harness.mjs';
const speed=+process.argv[2]||1.2, t0=+process.argv[3]||5, T=+process.argv[4]||1.1;
const sim=makeSim(); run(sim,0.5); const b=sim.brain,m=sim.muscles; let last=-1; const go=()=>b.input.move.set(0,0,speed);
run(sim,t0-0.5,{onTick:go});
run(sim,T,{onTick:(t)=>{ go(); if(t-last<0.025) return; last=t; const up=new Vector3(0,1,0).applyQuaternion(b.chest.q); const S=b.legs.filter(L=>L.state==='stance').sort((x,y)=>x.phase-y.phase)[0]||b.legs[0];
 let cz=0,n=0,cx=0; for(const c of m.contacts){cz+=c.p.z*c.f.y;cx+=c.p.x*c.f.y;n+=c.f.y;}
 let legM=0; for(const p of sim.rig.parts) if(/thigh|shin|foot/.test(p.name)&&!m.targets[p.i].planted){const A=m.acc[p.i]; legM+=p.p.clone().sub(b.balance.com).cross(A.lin.clone().multiplyScalar(p.mass)).x+p.inertia.x*A.ang.x;}
 console.log(t.toFixed(2),b.legs.map(L=>L.state.slice(0,2)).join(' '),'ph',(b.phase*2%1).toFixed(2),'pitch',up.z.toFixed(3),'roll',up.x.toFixed(3),'w',b.chest.w.x.toFixed(2),'| Mx need',m.need.M.x.toFixed(0),'leg',legM.toFixed(0),'got',m.got.M.x.toFixed(0),'| want',(b.want.z-S.ankle.z).toFixed(2),'cop',(cz/n-S.ankle.z).toFixed(2),'| acc',m.wantAcc.z.toFixed(2),'F',(m.got.F.z/74).toFixed(2),'Fy',(m.got.F.y/74).toFixed(1),'v',b.balance.vel.z.toFixed(2),'pelY',b.pelvis.p.y.toFixed(3),'vy',b.pelvis.v.y.toFixed(2),'hs',b.hSmooth.toFixed(3));
}});
