import { makeSim, run, Vector3 } from './harness.mjs';
const sim=makeSim(); run(sim,0.5); let last=-1; const b=sim.brain,m=sim.muscles;
const pitch=(q)=>{const d=new Vector3(0,-1,0).applyQuaternion(q);return Math.atan2(d.z,-d.y);};
const pp=(q)=>{const d=new Vector3(0,1,0).applyQuaternion(q);return Math.atan2(d.z,d.y);};
run(sim,0.5,{onTick:(t,s)=>{ b.input.move.set(0,0,1.2); if(t>0.74&&t-last>=0.008){last=t; const L=b.legs[0]; const Th=m.targets[L.thigh.i],Sh=m.targets[L.shin.i];
 console.log(t.toFixed(3),L.state,'s',L.s.toFixed(2),'thigh',pitch(L.thigh.q).toFixed(2),'→',pitch(Th.q).toFixed(2),'w',L.thigh.w.x.toFixed(1),'→',Th.w.x.toFixed(1),'knee',L.shin.angle?.toFixed(2),'→',Sh.angle.toFixed(2),'r',L.shin.rate?.toFixed(1),'→',Sh.rate.toFixed(1),'foot tgt',L.target.toArray().map(x=>x.toFixed(2)).join(' '),'ank',L.ankle.toArray().map(x=>x.toFixed(2)).join(' '),'pelvis pitch',pp(b.pelvis.q).toFixed(2),'w',b.pelvis.w.x.toFixed(1),'tauHip',L.thigh.torque.x.toFixed(0),'tauP',b.pelvis.torque.x.toFixed(0),'F',m.got.F.toArray().map(x=>x.toFixed(0)).join(' '),'M',m.got.M.x.toFixed(0),'/',m.need.M.x.toFixed(0));}
}});
