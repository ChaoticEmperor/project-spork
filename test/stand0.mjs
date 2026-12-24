import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3, Quaternion } from 'three';
import { PHYSICS, GROUPS } from '../src/config.js';
import { Rig } from '../src/rig.js';
import { Muscles } from '../src/muscles.js';
await RAPIER.init();
const w = new RAPIER.World({x:0,y:-9.81,z:0}); w.timestep=PHYSICS.dt; w.numSolverIterations=PHYSICS.solverIterations;
w.createCollider(RAPIER.ColliderDesc.cuboid(50,0.5,50).setTranslation(0,-0.5,0).setFriction(1).setCollisionGroups(GROUPS.world));
const rig=new Rig(RAPIER,w,new Vector3(0,0.002,0),0); const mus=new Muscles(rig);
for(const p of rig.parts) rig.setTone(p,0,1.0);
const com=new Vector3(), vel=new Vector3(), tmp=new Vector3();
const names=n=>rig.byName[n];
for(const n of ['thighL','shinL','footL','thighR','shinR','footR']) mus.targets[names(n).i].planted=true;
const corners=[]; for(const s of ['footL','footR']) for(const [x,z] of [[-1,-1],[1,-1],[-1,1],[1,1]]) corners.push({part:names(s),local:new Vector3(x*0.042,-0.04,z*0.122),p:new Vector3(),f:new Vector3(),maxN:2000,mu:0.7});
mus.contacts=corners;
let maxTilt=0;
const T=+process.argv[2]||6, push=+process.argv[3]||0;
for(let i=0;i<T/PHYSICS.dt;i++){
  rig.read();
  com.set(0,0,0); vel.set(0,0,0); for(const p of rig.parts){com.addScaledVector(p.p,p.mass/rig.totalMass); vel.addScaledVector(p.v,p.mass/rig.totalMass);}
  mus.com.copy(com);
  const mid=tmp.set(0,0,0); for(const c of corners){c.p.copy(c.local).applyQuaternion(c.part.q).add(c.part.p); mid.addScaledVector(c.p,1/8);}
  mus.rootAcc.set(20*(mid.x-com.x)-8*vel.x, 80*(0.985-names('pelvis').p.y)-16*names('pelvis').v.y, 20*(mid.z-0.01-com.z)-8*vel.z);
  for(const p of rig.parts){const t=mus.targets[p.i]; t.q.identity(); t.kp=250;t.kd=30; if(p.type==='hinge') t.angle=p.name.startsWith('fore')?-0.25:0.1;}
  mus.solve(); rig.applyTorques();
  if(push&&i===Math.round(2/PHYSICS.dt)) names('chest').body.applyImpulse({x:0,y:0,z:push},true);
  w.step();
  if(i%Math.round(0.5/PHYSICS.dt)===0) console.log((i*PHYSICS.dt).toFixed(2),'com',com.toArray().map(x=>x.toFixed(3)).join(' '),'v',vel.toArray().map(x=>x.toFixed(2)).join(' '),'pelvis y',names('pelvis').p.y.toFixed(3),'Fgot',mus.got.F.toArray().map(x=>x.toFixed(0)).join(' '),'need',mus.need.F.toArray().map(x=>x.toFixed(0)).join(' '),'M',mus.need.M.toArray().map(x=>x.toFixed(1)).join(' '),'|',mus.got.M.toArray().map(x=>x.toFixed(1)).join(' '));
}
