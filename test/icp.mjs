import { makeSim, run, fallen, Vector3 } from './harness.mjs';
const speed=+process.argv[2]||1.2, T=+process.argv[3]||2.2, t0=+process.argv[4]||0;
const sim=makeSim(); run(sim,0.5); const b=sim.brain,m=sim.muscles; let last=-1;
run(sim,T,{onTick:(t,s)=>{ b.input.move.set(0,0,speed); if(t<t0||t-last<0.03) return; last=t;
 const B=b.balance; let fx=0,fz=0,fn=0; for(const c of m.contacts){fx+=c.p.x*c.f.y;fz+=c.p.z*c.f.y;fn+=c.f.y;}
 const lat=v=>v.dot(b.left).toFixed(3), f=v=>v.dot(b.fwd).toFixed(3);
 console.log(t.toFixed(2),b.legs.map(L=>L.state==='stance'?'S':'-').join(''),'ph',b.phase.toFixed(2),'| LAT L',lat(b.legs[0].ankle),'R',lat(b.legs[1].ankle),'com',lat(B.com),'icp',lat(B.icp),'want',lat(b.want),'cop',(fx/fn).toFixed(3),'| FWD L',f(b.legs[0].ankle),'R',f(b.legs[1].ankle),'com',f(B.com),'icp',f(B.icp),'want',f(b.want),'cop',(fz/fn).toFixed(3),'| acc',m.wantAcc.toArray().map(x=>x.toFixed(1)).join(' '),'F/m',(m.got.F.x/74).toFixed(1),(m.got.F.z/74).toFixed(1),'Mz',m.need.M.z.toFixed(0),m.got.M.z.toFixed(0),'Mx',m.need.M.x.toFixed(0),m.got.M.x.toFixed(0),'swapIn',b.swapIn.toFixed(2),'tgt',b.legs.map(L=>L.state==='swing'?L.target.dot(b.fwd).toFixed(2):'-').join(' '),'grf',b.legs.map(L=>L.force.toFixed(0)).join(' '));
}});
