import { makeSim, run, Vector3 } from './harness.mjs';
const speed=+process.argv[2]||1.2, t0=+process.argv[3]||3, T=+process.argv[4]||1;
const sim=makeSim(); run(sim,0.5); const b=sim.brain,m=sim.muscles; let last=-1; const go=()=>b.input.move.set(0,0,speed);
run(sim,t0-0.5,{onTick:go}); const f=v=>v.dot(b.fwd).toFixed(3), la=v=>v.dot(b.left).toFixed(3);
run(sim,T,{onTick:(t)=>{ go(); if(t-last<0.02) return; last=t;
 const L=b.legs.find(l=>l.state==='swing'); if(!L){console.log(t.toFixed(2),'DS','com',f(b.balance.com),'v',f(b.balance.vel));return;}
 const S=b.legs[1-L.i];
 console.log(t.toFixed(2),L.i?'R':'L','s',L.s.toFixed(2),'swapIn',b.swapIn.toFixed(2),'| FWD tgt',f(L.target),'path',f(L.path.p),'ank',f(L.ankle),'vpath',f(L.path.v),'| y path',L.path.p.y.toFixed(3),'ank',L.ankle.y.toFixed(3),'| LAT tgt',la(L.target),'path',la(L.path.p),'ank',la(L.ankle),'| icp',f(b.balance.icp),'com',f(b.balance.com),'v',f(b.balance.vel),'stance',f(S.ankle),'want',f(b.want),'acc',m.wantAcc.z.toFixed(1),'got',((m.got.F.z)/74).toFixed(1),'Mneed',m.need.M.x.toFixed(0),'got',m.got.M.x.toFixed(0),'slack',m.slack.toFixed(0), 'pitch',(Math.asin(new Vector3(0,1,0).applyQuaternion(b.chest.q).dot(b.fwd))).toFixed(2),'pelV',b.pelvis.v.z.toFixed(2));
}});
