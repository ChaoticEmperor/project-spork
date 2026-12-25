// How well does he turn?   node test/turn.mjs <seeds> '<json, e.g. {"RUN.cornerMost":4}>' [cases, e.g. r90,s45]
// r = at a run, s = at a sprint, t = standing, g / w = off from standing at a run / a walk, then the angle.
// dir: he moves the new way (s) · done: and has 75% of his speed · vmin, mean: speed kept · lean of legs and trunk into the bend (degrees)
// 1/4: when head, chest and hips have made a quarter of the turn (s)
const [,,N0='8',js='{}',which]=process.argv;const N=+N0;
const {makeSim,run,fallen,Vector3}=await import('./harness.mjs');const C=await import('../src/config.js');
for(const [k,v] of Object.entries(JSON.parse(js))){const p=k.split('.');let o=C;while(p.length>1)o=o[p.shift()];o[p[0]]=v;}
const D=57.2958,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),yaw=q=>{const l=new Vector3(1,0,0).applyQuaternion(q);return Math.atan2(-l.z,l.x)};
const go=(i,v,h)=>{i.heading=h;i.move.set(Math.sin(h)*v,0,Math.cos(h)*v)};
const cases={r45:[3.3,45],r63:[3.3,63],r90:[3.3,90],r135:[3.3,135],r180:[3.3,178],s45:[4.8,45],s63:[4.8,63],s90:[4.8,90],s180:[4.8,178],s30:[4.8,30],s135:[4.8,135],t90:[0,90],t180:[0,178],g90:[0,90,3.3],g180:[0,178,3.3],w90:[0,90,1.35],w180:[0,178,1.35]};
const med=a=>{a=a.filter(x=>x!=null).sort((x,y)=>x-y);return a.length?a[a.length>>1]:NaN};
for(const n of (which?which.split(','):Object.keys(cases))){const [v,deg,g]=cases[n],R=[];let fell=0;
 for(let k=0;k<N;k++){const s=makeSim(),b=s.brain,sg=k%2?-1:1,A=deg/D*sg,P=b.rig.byName;const t0=v?3.6+(v>4?1.6:0)+k*.041:1+k*.03;let v0=0,t=0;run(s,t0,{onTick:(t)=>go(b.input,t<1.4?Math.min(v,3.3):v,0)});
  v0=b.balance.vel.length();const p0=b.balance.com.clone();const r={v0,vmin:9,done:null,half:{},body:null,lean:[],trunk:[],roll:0,back:null};
  run(s,4,{onTick:(_,__,i)=>{t=i/240;if(v)go(b.input,v,A);else if(g)go(b.input,g,A);else{b.input.move.set(0,0,0);b.input.heading=A;}const V=b.balance.vel,sp=Math.hypot(V.x,V.z);
   for(const part of ['head','chest','pelvis'])if(r.half[part]==null&&wrap(yaw(P[part].q))*sg>.25*Math.abs(A))r.half[part]=t;      // a quarter of the turn
   const vd=Math.atan2(V.x,V.z);if(v){const ok=Math.abs(wrap(vd-A))<.21;if(ok&&r.dir==null)r.dir=t;if(!ok)r.dir=null;if(ok&&sp>.75*v0&&r.done==null)r.done=t;if(sp<r.vmin&&t<2)r.vmin=sp;if(t<1.5)(r.vs??=[]).push(sp);}
   if(r.body==null&&Math.abs(wrap(yaw(P.pelvis.q)-A))<.21)r.body=t;
   const u=new Vector3(0,1,0).applyQuaternion(P.chest.q);// lean towards the inside: trunk, and foot-to-body
   const inn=new Vector3(V.z,0,-V.x).multiplyScalar(sg/Math.max(sp,.1));if(v&&t<1.6){r.trunk.push(Math.asin(u.dot(inn))*D);const L=b.gait.legs.find(L=>L.touch&&L.state==='stance');if(L){const d=b.balance.com.clone().sub(L.ankle);const x=Math.atan2(d.dot(inn),d.y)*D;(r.q??=[]).push(x);}}
   if(!v&&i===360)r.at=sp;if(!v)r.roll=Math.max(r.roll,Math.abs(Math.asin(u.dot(b.left)))*D);
   if(fallen(s)&&!r.f){r.f=1;fell++;}}});
  const pk=a=>{a=[...a].sort((x,y)=>x-y);return a[Math.floor(a.length*.9)]};r.ls=v&&r.q?pk(r.q):0;r.ts=v?pk(r.trunk):0;r.va=v?r.vs.reduce((a,b)=>a+b,0)/r.vs.length:0;R.push(r);s.world.free();}
 const f=(g,d=2)=>med(R.map(g)).toFixed(d);
 console.log(n.padEnd(5),v?`dir ${f(r=>r.dir)} done ${f(r=>r.done)}  vmin ${f(r=>100*r.vmin/r.v0,0)}% mean ${f(r=>100*r.va/r.v0,0)}% legs lean ${f(r=>r.ls,0)} trunk ${f(r=>r.ts,0)}`:`roll ${f(r=>r.roll,0)} v at 1.5s ${f(r=>r.at)}`,`hips there ${f(r=>r.body)}  1/4: head ${f(r=>r.half.head)} chest ${f(r=>r.half.chest)} hips ${f(r=>r.half.pelvis)}  fell ${fell}/${N}`);}
