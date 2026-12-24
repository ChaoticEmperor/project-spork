import { makeSim, run, Vector3 } from './harness.mjs'; import { go } from './scen.mjs';
const S={circle13:(t,i)=>go(i,1.3,t<2?0:(t-2)*0.8),turn13:(t,i)=>go(i,1.3,t<3?0:Math.PI),turn26:(t,i)=>go(i,2.6,t<3?0:Math.PI/2)};
const [,,name,from,dur,step]=process.argv; const sim=makeSim(); run(sim,0.5); const b=sim.brain,m=sim.muscles,t0=b.time; let last=-1;
const yaw=(p)=>{const f=new Vector3(0,0,1).applyQuaternion(p.q);let y=Math.atan2(f.x,f.z)-b.heading;return Math.atan2(Math.sin(y),Math.cos(y)).toFixed(2);};
run(sim,+from+ +dur,{onTick:(tt)=>{const t=tt-t0; S[name](t,b.input,sim); if(t>=+from&&t-last>=+step){last=t;
 console.log(t.toFixed(2),b.running?'R':'W','ph',b.phase.toFixed(2),b.legs.map(L=>L.state.slice(0,2)).join(' '),'head',b.heading.toFixed(2),'rate',b.headingRate.toFixed(2),'| rel yaw pel',yaw(b.pelvis),'chest',yaw(b.chest),'feet',b.legs.map(L=>yaw(L.foot)).join(' '),'thigh',b.legs.map(L=>yaw(L.thigh)).join(' '),'wy',b.pelvis.w.y.toFixed(2),b.chest.w.y.toFixed(2),'My',m.need.M.y.toFixed(0),m.got.M.y.toFixed(0),'v',b.balance.vel.dot(b.fwd).toFixed(2),b.balance.vel.dot(b.left).toFixed(2),'speed',b.speed.toFixed(2),'bias',b.vBias.x.toFixed(2),b.vBias.z.toFixed(2));}}});
