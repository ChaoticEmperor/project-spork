import { makeSim, run, Vector3 } from './harness.mjs';
const speed=+process.argv[2]||1.2, t0=+process.argv[3]||2.5, T=+process.argv[4]||0.8;
const sim=makeSim(); run(sim,0.5); const b=sim.brain,m=sim.muscles; const go=()=>b.input.move.set(0,0,speed);
run(sim,t0-0.5,{onTick:go}); const st=[];
for(let i=0;i<Math.round(T*240);i++){ go(); b.tick(); 
  const S=b.legs.filter(L=>L.state==='stance').sort((x,y)=>x.phase-y.phase)[0]||b.legs[0]; let cx=0,cz=0,n=0; for(const c of m.contacts){cx+=c.p.x*c.f.y;cz+=c.p.z*c.f.y;n+=c.f.y;}
  st.push({t:b.time,legs:b.legs.map(L=>L.state.slice(0,2)).join(' '),icp:b.balance.icp.clone(),om:b.balance.omega,want:b.want.clone(),S:S.ankle.clone(),cop:new Vector3(cx/n,0,cz/n),com:b.balance.com.clone(),acc:m.wantAcc.clone(),F:m.got.F.clone().multiplyScalar(1/74),need:m.need.M.clone(),got:m.got.M.clone(),slack:m.slack}); sim.world.step(); }
for(let i=0;i+13<=st.length;i+=6){const a=st[i],c=st[i+6]; const dx=c.icp.x-a.icp.x,dz=c.icp.z-a.icp.z,dt=6/240; const pex=a.icp.x+dx/2-dx/dt/a.om, pez=a.icp.z+dz/2-dz/dt/a.om; const mid=st[i+3];
 console.log(a.t.toFixed(3),a.legs,'FWD icp',(mid.icp.z-mid.S.z).toFixed(3),'want',(mid.want.z-mid.S.z).toFixed(3),'cop',(mid.cop.z-mid.S.z).toFixed(3),'eff',(pez-mid.S.z).toFixed(3),'| LAT icp',(mid.icp.x-mid.S.x).toFixed(3),'want',(mid.want.x-mid.S.x).toFixed(3),'cop',(mid.cop.x-mid.S.x).toFixed(3),'eff',(pex-mid.S.x).toFixed(3),'| acc',mid.acc.z.toFixed(2),'F',mid.F.z.toFixed(2),mid.F.y.toFixed(1),'M',mid.need.x.toFixed(0),mid.got.x.toFixed(0),'My',mid.need.y.toFixed(0),mid.got.y.toFixed(0),'Mz',mid.need.z.toFixed(0),mid.got.z.toFixed(0),'ax',mid.acc.x.toFixed(2),mid.F.x.toFixed(2),'slack',mid.slack.toFixed(0));}
