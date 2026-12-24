import { makeSim, run, Vector3 } from './harness.mjs';
const speed=+process.argv[2]||1.2, t0=+process.argv[3]||2.5, T=+process.argv[4]||0.8;
const sim=makeSim(); run(sim,0.5); const b=sim.brain,m=sim.muscles; const go=()=>b.input.move.set(0,0,speed);
run(sim,t0-0.5,{onTick:go}); let pv=null, prevF=null; const rows=[]; let n=0;
const acc={x:[],y:[],z:[]};
run(sim,T,{onTick:(t)=>{ go(); // at this moment vel is from last tick; compute after
}});
// manual loop for precise pairing
const st=[];
for(let i=0;i<Math.round(T*240);i++){ go(); b.tick(); const v0=b.balance.vel.clone(), F=m.got.F.clone(), need=m.need.F.clone(), want=m.wantAcc.clone(); sim.world.step();
  const v1=new Vector3(); for(const p of sim.rig.parts){const l=p.body.linvel(); v1.x+=l.x*p.mass/74; v1.y+=l.y*p.mass/74; v1.z+=l.z*p.mass/74;}
  const a=v1.sub(v0).multiplyScalar(240); st.push({t:b.time,a,F:F.multiplyScalar(1/74),want,legs:b.legs.map(L=>L.state[0]+L.state[1]).join(' ')}); }
// 25ms averages
for(let i=0;i+6<=st.length;i+=6){const s=st.slice(i,i+6);const av=(f)=>s.reduce((q,x)=>q+f(x),0)/6; console.log(s[0].t.toFixed(3),s[0].legs,'| x want',av(x=>x.want.x).toFixed(2),'cmd',av(x=>x.F.x).toFixed(2),'real',av(x=>x.a.x).toFixed(2),'| z want',av(x=>x.want.z).toFixed(2),'cmd',av(x=>x.F.z).toFixed(2),'real',av(x=>x.a.z).toFixed(2),'| y cmd',(av(x=>x.F.y)-9.81).toFixed(2),'real',av(x=>x.a.y).toFixed(2));}
