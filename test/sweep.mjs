import { makeSim, run, fallen, Vector3 } from './harness.mjs';
export function trial({speed=1.2,T=12,setup,heading}={}){
  const sim=makeSim(); setup?.(sim); run(sim,0.5); const b=sim.brain; let fell=null, sv=0,n=0,latMax=0,pitch=0,roll=0,sum=0,tq=0; const up=new Vector3(), v0=new Vector3();
  run(sim,T,{onTick:(t)=>{ b.input.move.set(0,0,speed); if(!fell&&fallen(sim)) fell=t; if(t>3&&!fell){ sv+=b.balance.vel.z; n++; up.set(0,1,0).applyQuaternion(b.chest.q); pitch+=up.z**2; roll+=up.x**2; latMax=Math.max(latMax,Math.abs(b.balance.vel.x)); for(const p of sim.rig.parts) tq+=p.torque.lengthSq(); } }});
  return {fell, v:n?sv/n:0, lat:latMax, pitch:Math.sqrt(pitch/n), roll:Math.sqrt(roll/n), tq:Math.sqrt(tq/n)};
}
export const fmt=(r)=>`${r.fell?'FELL '+r.fell.toFixed(1):'ok       '} v=${r.v.toFixed(2)} lat=${r.lat.toFixed(2)} pitch=${r.pitch.toFixed(3)} roll=${r.roll.toFixed(3)} tq=${r.tq.toFixed(0)}`;
if(process.argv[1].endsWith('sweep.mjs')) for(const w of [[1,0.7],[1,0.3],[1,0.15],[1,0.05],[1,0.02]]) for(const v of [0.6,1.2,1.6]) console.log('Fh,M',w.join(),'v',v,fmt(trial({speed:v,setup:s=>{s.muscles.weights.Fh=w[0];s.muscles.weights.Mtilt=w[1];s.muscles.weights.Myaw=w[1];}})));
